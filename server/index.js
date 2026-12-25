// SE7ENX local backend — Express + WebSocket bridge to a Shelly Gen3 2PM.
//
// Responsibilities:
//  * keep the control key on the server (client exchanges it once for a signed token)
//  * validate relay ids, serialize conflicting commands
//  * read actual hardware status (Switch.GetStatus) on a configurable poll
//  * broadcast authoritative state over WebSocket
//  * never report success the hardware did not confirm

import './env.js' // must run first: loads ../.env into process.env
import express from 'express'
import { WebSocketServer } from 'ws'
import http from 'http'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { readStatus, setRelay, shellyInfo } from './shelly.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 4096)
const CONTROL_KEY = process.env.S7X_CONTROL_KEY || process.env.SE7ENX_CONTROL_KEY || 'se7enx-local'
const POLL_MS = Math.max(1000, Number(process.env.POLL_INTERVAL_MS || 2000))
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12

// ---------------------------------------------------------------------------
// Session tokens (HMAC-SHA256, server-side secret). The raw control key is
// never sent to the client after the initial exchange and never embedded in JS.
// ---------------------------------------------------------------------------
const sign = payload =>
  crypto.createHmac('sha256', CONTROL_KEY).update(payload).digest('base64url')

function issueToken() {
  const payload = `${Date.now()}.${crypto.randomBytes(8).toString('hex')}`
  return { token: `${payload}.${sign(payload)}`, expires: Date.now() + TOKEN_TTL_MS }
}

function verifyToken(token) {
  if (typeof token !== 'string') return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [ts, rnd, sig] = parts
  const expected = sign(`${ts}.${rnd}`)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false
  if (Date.now() > Number(ts) + TOKEN_TTL_MS) return false
  return true
}

const authFrom = req => {
  const h = req.headers.authorization || ''
  const q = typeof req.query?.token === 'string' ? req.query.token : ''
  return h.startsWith('Bearer ') ? h.slice(7) : q
}

// ---------------------------------------------------------------------------
// Authoritative hardware state
// ---------------------------------------------------------------------------
const state = {
  connected: false,
  relays: { 0: { on: false, power: null }, 1: { on: false, power: null } },
  lastUpdate: 0,
  lastError: null
}

let pollBusy = false
const commandQueue = Promise.resolve() // serialize relay commands

async function pollOnce() {
  if (pollBusy) return
  pollBusy = true
  try {
    const s = await readStatus()
    const changed =
      s[0].on !== state.relays[0].on || s[1].on !== state.relays[1].on ||
      !state.connected
    state.relays = s
    state.connected = true
    state.lastError = null
    state.lastUpdate = Date.now()
    if (changed) broadcast()
  } catch (err) {
    const wasConnected = state.connected
    state.connected = false
    state.lastError = err.message
    state.lastUpdate = Date.now()
    if (wasConnected) broadcast() // announce loss of hardware
  } finally {
    pollBusy = false
  }
}

setInterval(pollOnce, POLL_MS)
pollOnce()

// ---------------------------------------------------------------------------
// HTTP API
// ---------------------------------------------------------------------------
const app = express()
app.use(express.json())

const statusPayload = () => ({
  connected: state.connected,
  mock: shellyInfo().mock,
  shellyIp: shellyInfo().ip,
  pollIntervalMs: POLL_MS,
  relays: {
    0: { on: state.relays[0].on, power: state.relays[0].power },
    1: { on: state.relays[1].on, power: state.relays[1].power }
  },
  lastUpdate: state.lastUpdate,
  lastError: state.lastError,
  serverTime: Date.now()
})

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'se7enx' }))

// Exchange control key -> short-lived session token
app.post('/api/session', (req, res) => {
  const key = req.body?.key
  const ok =
    typeof key === 'string' &&
    key.length === CONTROL_KEY.length &&
    crypto.timingSafeEqual(Buffer.from(key), Buffer.from(CONTROL_KEY))
  if (!ok) return res.status(401).json({ error: 'Invalid control key' })
  const { token, expires } = issueToken()
  res.json({ token, expires, ...statusPayload() })
})

const requireAuth = (req, res, next) => {
  if (!verifyToken(authFrom(req))) return res.status(401).json({ error: 'Unauthorized' })
  next()
}

app.get('/api/status', requireAuth, (_req, res) => {
  res.json(statusPayload())
})

// Force an immediate hardware read (used on reconnect / app reload)
app.post('/api/status/refresh', requireAuth, async (_req, res) => {
  await pollOnce()
  res.json(statusPayload())
})

// Set a relay — confirmed against hardware before responding
app.post('/api/relay', requireAuth, (req, res) => {
  const id = Number(req.body?.id)
  const on = req.body?.on
  if (![0, 1].includes(id)) return res.status(400).json({ error: 'Invalid relay id (use 0 or 1)' })
  if (typeof on !== 'boolean') return res.status(400).json({ error: 'Field "on" must be boolean' })

  const job = commandQueue.then(async () => {
    const confirmed = await setRelay(id, on)
    state.relays[id] = confirmed
    state.connected = true
    state.lastError = null
    state.lastUpdate = Date.now()
    broadcast()
    return confirmed
  })
  commandQueue.catch(() => {}) // keep the chain alive after failures

  job
    .then(confirmed => res.json({ ok: true, id, ...statusPayload(), confirmed }))
    .catch(err => {
      state.connected = false
      state.lastError = err.message
      state.lastUpdate = Date.now()
      broadcast()
      res.status(502).json({ ok: false, error: err.message || 'Shelly unreachable' })
    })
})

// ---------------------------------------------------------------------------
// Production: serve the built frontend from the same origin
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve(__dirname, '../dist')
  app.use(express.static(dist))
  app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

// ---------------------------------------------------------------------------
// WebSocket — push authoritative state; accept token auth + live commands
// ---------------------------------------------------------------------------
const server = http.createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

const clients = new Set()

function broadcast() {
  const msg = JSON.stringify({ type: 'state', ...statusPayload() })
  for (const ws of clients) {
    if (ws.readyState === 1) ws.send(msg)
  }
}

wss.on('connection', ws => {
  ws.isAuthed = false
  clients.add(ws)

  const hello = () =>
    ws.send(JSON.stringify({ type: 'hello', ...statusPayload() }))

  ws.on('message', raw => {
    let msg
    try { msg = JSON.parse(raw) } catch { return }

    if (msg.type === 'auth') {
      if (verifyToken(msg.token)) {
        ws.isAuthed = true
        ws.send(JSON.stringify({ type: 'auth:ok' }))
        hello()
      } else {
        ws.send(JSON.stringify({ type: 'auth:fail', error: 'Invalid token' }))
        ws.close(4001, 'unauthorized')
      }
      return
    }

    if (!ws.isAuthed) return ws.close(4001, 'unauthorized')

    if (msg.type === 'relay') {
      const id = Number(msg.id)
      const on = msg.on
      if (![0, 1].includes(id) || typeof on !== 'boolean') {
        return ws.send(JSON.stringify({ type: 'relay:error', id, error: 'Invalid command' }))
      }
      commandQueue
        .then(() => setRelay(id, on))
        .then(confirmed => {
          state.relays[id] = confirmed
          state.connected = true
          state.lastError = null
          state.lastUpdate = Date.now()
          broadcast()
        })
        .catch(err => {
          state.connected = false
          state.lastError = err.message
          broadcast()
          ws.send(JSON.stringify({ type: 'relay:error', id, error: err.message }))
        })
      return
    }

    if (msg.type === 'ping') ws.send(JSON.stringify({ type: 'pong', t: Date.now() }))
  })

  ws.on('close', () => clients.delete(ws))
  ws.on('error', () => clients.delete(ws))

  hello() // status-only snapshot until the client authenticates
})

// Periodic heartbeat so dead sockets are reaped
setInterval(() => {
  for (const ws of clients) {
    if (ws.readyState === 1) ws.ping()
    else clients.delete(ws)
  }
}, 15000)

server.listen(PORT, '0.0.0.0', () => {
  const info = shellyInfo()
  console.log(`\n  ╔══════════════════════════════════════════════╗`)
  console.log(`  ║  SE7ENX backend — port ${String(PORT).padEnd(5)}                     ║`)
  console.log(`  ║  Shelly: ${info.ip.padEnd(15)} ${info.mock ? '[SIMULATION]' : '[REAL HW]'}    ║`)
  console.log(`  ║  Poll: ${String(POLL_MS).padEnd(6)} ms                         ║`)
  console.log(`  ╚══════════════════════════════════════════════╝\n`)
})

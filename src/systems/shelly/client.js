// SE7ENX frontend <-> backend client.
// REST for commands (with hardware confirmation), WebSocket for pushed state.
import { useStore } from '../../store/useStore'

const TOKEN_KEY = 'se7enx-token'

let ws = null
let wsAuthed = false
let retry = 0
let retryTimer = null
let refreshTimer = null
let onStateCb = null
let closedByUs = false

export function getToken() {
  return useStore.getState().token || sessionStorage.getItem(TOKEN_KEY) || null
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers['Authorization'] = `Bearer ${token}`
  let res
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new Error('Backend unreachable')
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) {
    useStore.getState().clearToken()
    throw new Error('Unauthorized — control key required')
  }
  if (!res.ok) {
    if (res.status >= 500) throw new Error('Backend unreachable — is the SE7ENX server running?')
    throw new Error(data.error || `HTTP ${res.status}`)
  }
  return data
}

export async function login(key) {
  const data = await api('/api/session', { method: 'POST', body: { key } })
  useStore.getState().setToken(data.token)
  useStore.getState().applyHw({
    connected: data.connected,
    mock: data.mock,
    shellyIp: data.shellyIp,
    pollIntervalMs: data.pollIntervalMs,
    relays: data.relays,
    lastUpdate: data.lastUpdate,
    lastError: data.lastError,
    backendOk: true
  })
  connectWS()
  return data
}

export async function fetchStatus() {
  const data = await api('/api/status')
  useStore.getState().applyHw({
    connected: data.connected,
    mock: data.mock,
    shellyIp: data.shellyIp,
    pollIntervalMs: data.pollIntervalMs,
    relays: data.relays,
    lastUpdate: data.lastUpdate,
    lastError: data.lastError,
    backendOk: true
  })
  return data
}

/**
 * Send a relay command. Resolves ONLY with the hardware-confirmed state
 * (backend re-reads Switch.GetStatus before answering). Throws on failure so
 * callers can revert optimistic animation — never fake success.
 */
export async function setRelay(id, on) {
  const data = await api('/api/relay', { method: 'POST', body: { id, on } })
  useStore.getState().applyHw({
    connected: data.connected,
    relays: data.relays,
    lastUpdate: data.lastUpdate,
    lastError: data.lastError,
    mock: data.mock
  })
  return data
}

function scheduleReconnect() {
  if (closedByUs) return
  const delay = Math.min(8000, 700 * Math.pow(2, retry++))
  clearTimeout(retryTimer)
  retryTimer = setTimeout(connectWS, delay)
}

export function connectWS() {
  const token = getToken()
  if (!token) return
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return
  closedByUs = false

  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  try {
    ws = new WebSocket(`${proto}://${location.host}/ws`)
  } catch {
    scheduleReconnect()
    return
  }

  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'auth', token }))
    retry = 0
    fetchStatus().catch(() => {})
  }

  ws.onmessage = ev => {
    let msg
    try { msg = JSON.parse(ev.data) } catch { return }
    if (msg.type === 'auth:ok') {
      wsAuthed = true
      useStore.getState().applyHw({ backendOk: true })
      startRefreshFallback()
    } else if (msg.type === 'auth:fail') {
      useStore.getState().clearToken()
      ws.close()
    } else if (msg.type === 'state' || msg.type === 'hello') {
      useStore.getState().applyHw({
        connected: msg.connected,
        mock: msg.mock,
        shellyIp: msg.shellyIp,
        pollIntervalMs: msg.pollIntervalMs,
        relays: msg.relays,
        lastUpdate: msg.lastUpdate,
        lastError: msg.lastError,
        backendOk: true
      })
      onStateCb?.(msg)
    } else if (msg.type === 'relay:error') {
      onStateCb?.(msg)
    }
  }

  ws.onclose = () => {
    wsAuthed = false
    if (!closedByUs) {
      useStore.getState().applyHw({ backendOk: false })
      scheduleReconnect()
    }
  }
  ws.onerror = () => ws?.close()
}

export function disconnectWS() {
  closedByUs = true
  clearTimeout(retryTimer)
  clearInterval(refreshTimer)
  ws?.close()
  ws = null
}

// REST polling fallback keeps state fresh even if the WS is down
function startRefreshFallback() {
  clearInterval(refreshTimer)
  refreshTimer = setInterval(() => {
    if (useStore.getState().token) fetchStatus().catch(() => {})
  }, 5000)
}

export function onBackendState(cb) {
  onStateCb = cb
}

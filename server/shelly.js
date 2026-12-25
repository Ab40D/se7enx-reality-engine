// SE7ENX — Shelly Gen3 2PM RPC service.
// Real hardware is the source of truth. Every state we report comes from
// Switch.GetStatus responses — never from optimistic bookkeeping.

const SHELLY_IP = process.env.SHELLY_IP || '192.168.1.2'
const MOCK = String(process.env.SHELLY_MOCK_SHELLY || process.env.SE7ENX_MOCK_SHELLY || '').toLowerCase() === 'true'
const AUTH = process.env.SHELLY_USER
  ? 'Basic ' + Buffer.from(`${process.env.SHELLY_USER}:${process.env.SHELLY_PASS || ''}`).toString('base64')
  : null
const TIMEOUT_MS = 4000

const RELAY_IDS = [0, 1]

// ---- mock state (explicitly labeled via status.mock) --------------------
const mockState = { 0: false, 1: false }

async function rpc(method, params = {}) {
  if (MOCK) return mockRpc(method, params)
  const qs = new URLSearchParams({ ...params }).toString()
  const url = `http://${SHELLY_IP}/rpc/${method}${qs ? '?' + qs : ''}`
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: AUTH ? { Authorization: AUTH } : {}
    })
    if (!res.ok) throw new Error(`Shelly HTTP ${res.status}`)
    const body = await res.json()
    if (body && body.code && body.message) throw new Error(`Shelly RPC ${body.code}: ${body.message}`)
    return body
  } finally {
    clearTimeout(t)
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

async function mockRpc(method, params) {
  await sleep(60 + Math.random() * 90) // simulate LAN latency
  if (method === 'Switch.GetStatus') {
    const id = Number(params.id)
    return { id, output: !!mockState[id], voltage: 230.1, power: id === 0 ? 42.5 : 11.2, temperature: 31.4 }
  }
  if (method === 'Switch.Set') {
    const id = Number(params.id)
    mockState[id] = params.on === 'true' || params.on === true
    await sleep(40)
    return { id, was_on: mockState[id] }
  }
  if (method === 'Sys.GetStatus') return { uptime: 12345, ram_total: 262144, ram_free: 180000 }
  throw new Error('mock: unknown method ' + method)
}

// ---- public API --------------------------------------------------------

export function shellyInfo() {
  return { ip: SHELLY_IP, mock: MOCK }
}

/** Read both channels from the device. Throws on failure. */
export async function readStatus() {
  const [s0, s1] = await Promise.all([rpc('Switch.GetStatus', { id: '0' }), rpc('Switch.GetStatus', { id: '1' })])
  const valid = s => typeof s?.output === 'boolean'
  if (!valid(s0) || !valid(s1)) throw new Error('Malformed Shelly status payload')
  return {
    0: { on: s0.output, power: s0.power ?? null },
    1: { on: s1.output, power: s1.power ?? null }
  }
}

/**
 * Set a relay and confirm with a fresh status read.
 * Returns the CONFIRMED state from hardware. Throws if unreachable or if the
 * device did not actually change to the requested state.
 */
export async function setRelay(id, on) {
  if (!RELAY_IDS.includes(id)) throw Object.assign(new Error('Invalid relay id'), { status: 400 })
  await rpc('Switch.Set', { id: String(id), on: on ? 'true' : 'false' })
  const status = await rpc('Switch.GetStatus', { id: String(id) })
  if (typeof status?.output !== 'boolean') throw new Error('Malformed Shelly response after set')
  if (status.output !== on) throw new Error(`Relay ${id} did not reach requested state (hardware says ${status.output})`)
  return { on: status.output, power: status.power ?? null }
}

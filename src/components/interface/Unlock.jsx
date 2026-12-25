import { useState } from 'react'
import { motion } from 'framer-motion'
import { login } from '../../systems/shelly/client'
import { useStore } from '../../store/useStore'
import { audio } from '../../systems/audio/audio'

// Local access gate: the control key never leaves the server config —
// the client exchanges it once for a signed session token.
export function Unlock() {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  async function submit(e) {
    e?.preventDefault()
    if (busy || !key) return
    setBusy(true)
    setErr(null)
    audio.init()
    audio.uiTick()
    try {
      await login(key.trim())
      audio.confirm()
    } catch (e2) {
      setErr(e2.message)
      audio.error()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={styles.backdrop}>
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        style={styles.card}
      >
        <div style={styles.logo}>
          SE7EN<span style={{ color: '#c9a86a' }}>X</span>
        </div>
        <div style={styles.sub}>REALITY ENGINE — LOCAL ACCESS</div>
        <form onSubmit={submit} style={{ width: '100%' }}>
          <input
            autoFocus
            type="password"
            value={key}
            onChange={e => setKey(e.target.value)}
            placeholder="Control key"
            style={styles.input}
            autoComplete="current-password"
          />
          <button type="submit" disabled={busy || !key} style={{ ...styles.btn, opacity: busy || !key ? 0.5 : 1 }}>
            {busy ? 'AUTHENTICATING…' : 'ENTER THE ROOM'}
          </button>
        </form>
        {err && <div style={styles.err}>{err}</div>}
        <div style={styles.hint}>
          Local key is set in <code>.env</code> → <code>SE7ENX_CONTROL_KEY</code>
          <br />
          demo default: <code>se7enx-local</code>
        </div>
      </motion.div>
    </div>
  )
}

const styles = {
  backdrop: {
    position: 'fixed',
    inset: 0,
    background: 'radial-gradient(1200px 700px at 50% 30%, #0c1018 0%, #05070a 70%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100
  },
  card: {
    width: 'min(400px, 88vw)',
    padding: '38px 34px',
    background: 'rgba(12, 15, 21, 0.82)',
    border: '1px solid rgba(201, 168, 106, 0.28)',
    borderRadius: 14,
    boxShadow: '0 30px 90px rgba(0,0,0,0.6)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 14,
    backdropFilter: 'blur(14px)'
  },
  logo: {
    fontSize: 42,
    fontWeight: 800,
    letterSpacing: '0.22em',
    color: '#f2efe8',
    fontFamily: 'Inter, Segoe UI, system-ui, sans-serif'
  },
  sub: {
    fontSize: 10,
    letterSpacing: '0.42em',
    color: '#8b93a3',
    marginBottom: 10
  },
  input: {
    width: '100%',
    padding: '13px 16px',
    marginBottom: 12,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 8,
    color: '#eee',
    fontSize: 15,
    letterSpacing: '0.12em',
    outline: 'none'
  },
  btn: {
    width: '100%',
    padding: '13px 16px',
    background: 'linear-gradient(180deg, #d9b878, #b8934f)',
    color: '#14110a',
    border: 'none',
    borderRadius: 8,
    fontSize: 12.5,
    fontWeight: 800,
    letterSpacing: '0.24em',
    cursor: 'pointer'
  },
  err: { color: '#ff7b6e', fontSize: 12.5, textAlign: 'center' },
  hint: { color: '#697184', fontSize: 11, textAlign: 'center', lineHeight: 1.7, marginTop: 6 },
  code: { fontFamily: 'monospace' }
}

// SE7ENX HUD — boot sequence, cinematic overlay, floating control panel,
// interaction prompt, toasts, mobile joystick. Secondary to the 3D room.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../../store/useStore'
import { setRelay, fetchStatus } from '../../systems/shelly/client'
import { audio } from '../../systems/audio/audio'
import { input, isTouchDevice } from '../../systems/input'
import { skipIntro } from '../camera/Intro'

const GOLD = '#c9a86a'

export function HUD() {
  const phase = useStore(s => s.phase)
  return (
    <>
      {phase === 'boot' && <BootOverlay />}
      {phase === 'intro' && <IntroOverlay />}
      {phase === 'free' && <MainHUD />}
      <Toasts />
    </>
  )
}

// ---------------------------------------------------------------------------
function Logo({ size = 54, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, letterSpacing: '0.6em', filter: 'blur(8px)' }}
      animate={{ opacity: 1, letterSpacing: '0.22em', filter: 'blur(0px)' }}
      transition={{ duration: 1.6, delay, ease: [0.16, 1, 0.3, 1] }}
      style={{
        fontSize: size,
        fontWeight: 800,
        color: '#f4f1ea',
        fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
        textShadow: '0 0 40px rgba(201,168,106,0.25)'
      }}
    >
      SE7EN<span style={{ color: GOLD }}>X</span>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
function BootOverlay() {
  const setPhase = useStore(s => s.setPhase)
  const [p, setP] = useState(0)
  const [label, setLabel] = useState('WAKING RENDERER')
  const stages = [
    [18, 'COMPILING SHADERS'],
    [40, 'BUILDING GEOMETRY'],
    [62, 'BAKING MATERIALS'],
    [80, 'LINKING HARDWARE BRIDGE'],
    [93, 'CALIBRATING LIGHT']
  ]

  useEffect(() => {
    const t0 = performance.now()
    const DUR = 2600
    let raf
    const tick = () => {
      const t = Math.min(1, (performance.now() - t0) / DUR)
      const v = Math.round(t * 100)
      setP(v)
      for (const [th, name] of stages) if (v >= th) setLabel(name)
      if (t >= 1) {
        setTimeout(() => setPhase('intro'), 350)
      } else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div style={styles.full}>
      <Logo delay={0.2} />
      <div style={styles.bootSub}>REALITY ENGINE</div>
      <div style={styles.bootBarWrap}>
        <div style={{ ...styles.bootBar, width: `${p}%` }} />
      </div>
      <div style={styles.bootLabel}>
        {label} — {p}%
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function IntroOverlay() {
  const toggleAudio = useStore(s => s.toggleAudio)
  const audioEnabled = useStore(s => s.audioEnabled)
  const [elapsed, setElapsed] = useState(0)
  const DUR = 13.5

  useEffect(() => {
    const id = setInterval(() => setElapsed(e => e + 0.1), 100)
    return () => clearInterval(id)
  }, [])

  function onSkip() {
    audio.uiTick()
    skipIntro()
  }

  return (
    <div style={{ ...styles.full, pointerEvents: 'auto', background: 'transparent' }}>
      <div style={styles.introTop}>
        <button style={styles.ghostBtn} onClick={() => { toggleAudio(); audio.init() }}>
          {audioEnabled ? '♪ SOUND ON' : '♪ SOUND OFF'}
        </button>
        <button style={styles.skipBtn} onClick={onSkip} data-testid="skip-intro">
          SKIP INTRO ›
        </button>
      </div>

      <div style={{ position: 'absolute', top: '34%', left: 0, right: 0, textAlign: 'center' }}>
        <Logo size={64} delay={0.6} />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8, duration: 1.4 }}
          style={styles.introTag}
        >
          THE ROOM IS THE INTERFACE
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 3.2, duration: 1.2 }}
          style={styles.introStatus}
        >
          ESTABLISHING LINK · SHELLY GEN3 2PM · LOCAL RPC
        </motion.div>
      </div>

      <div style={styles.introTimeline}>
        <div style={{ ...styles.introTimelineFill, width: `${Math.min(100, (elapsed / DUR) * 100)}%` }} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function MainHUD() {
  const isMobile = useStore(s => s.isMobile)
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 20 }}>
      <StatusChip />
      <PanelWrap />
      <PromptBar />
      <InspectCard />
      <Hints />
      {isMobile && <Joystick />}
    </div>
  )
}

// ---------------------------------------------------------------------------
function StatusChip() {
  const hw = useStore(s => s.hw)
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick(v => v + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const age = hw.lastUpdate ? Math.round((Date.now() - hw.lastUpdate) / 1000) : null
  const backend = hw.backendOk
  const online = backend && hw.connected
  const color = !backend ? '#8a93a5' : online ? '#5ad67d' : '#ff6b5e'
  const label = !backend ? 'BACKEND OFFLINE' : online ? (hw.mock ? 'HW · SIMULATION' : 'HW ONLINE') : 'HW OFFLINE'

  return (
    <motion.div
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4 }}
      style={styles.statusChip}
      data-testid="status-chip"
      data-online={online}
      data-mock={hw.mock}
      title={hw.lastError || `Shelly ${hw.shellyIp} · poll ${hw.pollIntervalMs}ms`}
    >
      <span style={{ ...styles.dot, background: color, boxShadow: `0 0 8px ${color}` }} />
      <span style={styles.statusText}>{label}</span>
      <span style={styles.statusIp}>{hw.shellyIp}</span>
      {hw.mock && <span style={styles.simBadge}>SIMULATION</span>}
      <span style={styles.statusAge}>{online && age !== null ? `sync ${age}s` : hw.lastError ? 'no response' : ''}</span>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
function PanelWrap() {
  const showPanel = useStore(s => s.showPanel)
  const togglePanel = useStore(s => s.togglePanel)
  return (
    <div style={{ position: 'absolute', top: 14, right: 14, pointerEvents: 'auto', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <AnimatePresence>{showPanel && <Panel />}</AnimatePresence>
      <button style={styles.iconBtn} onClick={() => { togglePanel(); audio.uiTick() }} title="Toggle panel">
        {showPanel ? '⟩' : '⟨'}
      </button>
    </div>
  )
}

function Panel() {
  const hw = useStore(s => s.hw)
  const pending = useStore(s => s.pending)
  const time = useStore(s => s.time)
  const timeAuto = useStore(s => s.timeAuto)
  const weather = useStore(s => s.weather)
  const cameraMode = useStore(s => s.cameraMode)
  const quality = useStore(s => s.quality)
  const master = useStore(s => s.master)
  const ambience = useStore(s => s.ambience)
  const audioEnabled = useStore(s => s.audioEnabled)
  const st = useStore()

  async function toggleRelay(id) {
    if (pending[id]) return
    const on = !hw.relays[id]?.on
    audio.switchClick(on)
    st.setPending(id, true)
    try {
      await setRelay(id, on)
      audio.confirm()
      st.toast(`Lamp 0${id + 1} ${on ? 'ON' : 'OFF'} — confirmed by Shelly`, 'ok')
    } catch (e) {
      audio.error()
      st.toast(`Command failed — Lamp 0${id + 1} reverted (${e.message})`, 'error')
    } finally {
      st.setPending(id, false)
    }
  }

  const relayRows = [
    { id: 0, name: 'Lamp 01', sub: 'Ceiling pendants · ch. 0' },
    { id: 1, name: 'Lamp 02', sub: 'Desk · floor · sconces · ch. 1' }
  ]

  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      style={styles.panel}
    >
      <div style={styles.panelHead}>
        <span style={styles.panelTitle}>SE7ENX CONTROL</span>
        <span style={styles.panelMono}>poll {hw.pollIntervalMs}ms</span>
      </div>

      {/* relays */}
      {relayRows.map(r => {
        const on = !!hw.relays[r.id]?.on
        const busy = pending[r.id]
        return (
          <div key={r.id} style={styles.relayRow}>
            <div style={{ flex: 1 }}>
              <div style={styles.relayName}>
                {r.name}
                {busy && <span style={styles.pending}> · sending…</span>}
                {!hw.connected && <span style={styles.offlineTag}> unreachable</span>}
              </div>
              <div style={styles.relaySub}>{r.sub}</div>
            </div>
            <button
              data-testid={`relay-${r.id}`}
              style={{
                ...styles.toggle,
                background: on ? 'linear-gradient(180deg,#e8c88a,#b8934f)' : 'rgba(255,255,255,0.1)',
                opacity: busy ? 0.55 : 1
              }}
              onClick={() => toggleRelay(r.id)}
              disabled={busy}
            >
              <span style={{ ...styles.knob, transform: on ? 'translateX(22px)' : 'translateX(0)' }} />
            </button>
            <span style={{ ...styles.relayState, color: on ? '#ffd98a' : '#7c8494' }}>{on ? 'ON' : 'OFF'}</span>
          </div>
        )
      })}

      <Divider label="ENVIRONMENT" />

      <div style={styles.row}>
        <span style={styles.rowLabel}>Time</span>
        <span style={styles.rowValue}>{String(Math.floor(time)).padStart(2, '0')}:{String(Math.floor((time % 1) * 60)).padStart(2, '0')}</span>
      </div>
      <input
        type="range"
        min={0}
        max={24}
        step={0.1}
        value={time}
        onChange={e => st.setTime(parseFloat(e.target.value))}
        style={styles.range}
      />
      <div style={styles.chipRow}>
        {[
          ['Morning', 8.2, 'clear'],
          ['Afternoon', 14, 'clear'],
          ['Sunset', 18.7, 'clear'],
          ['Night', 21.4, 'clear']
        ].map(([name, t]) => (
          <button
            key={name}
            style={{ ...styles.chip, ...(Math.abs(time - t) < 0.6 && weather === 'clear' ? styles.chipActive : {}) }}
            onClick={() => { st.setTime(t); st.setWeather('clear'); audio.uiTick() }}
          >
            {name}
          </button>
        ))}
        <button
          style={{ ...styles.chip, ...(timeAuto ? styles.chipActive : {}) }}
          onClick={() => st.toggleTimeAuto()}
        >
          Auto
        </button>
      </div>

      <div style={styles.chipRow}>
        {[
          ['Clear', 'clear'],
          ['Cloudy', 'cloudy'],
          ['Rain', 'rain']
        ].map(([name, w]) => (
          <button
            key={w}
            style={{ ...styles.chip, ...(weather === w ? styles.chipActive : {}) }}
            onClick={() => { st.setWeather(w); audio.uiTick() }}
          >
            {name}
          </button>
        ))}
        <button
          style={{ ...styles.chip, ...(weather === 'clear' && time > 20 ? styles.chipActive : {}) }}
          onClick={() => { st.setWeather('night'); audio.uiTick() }}
        >
          Night mode
        </button>
      </div>

      <Divider label="VIEW" />

      <div style={styles.chipRow}>
        {[
          ['First person', 'first'],
          ['Orbit', 'orbit'],
          ['Cinematic', 'cinematic']
        ].map(([name, m]) => (
          <button
            key={m}
            style={{ ...styles.chip, ...(cameraMode === m ? styles.chipActive : {}) }}
            onClick={() => { st.setCameraMode(m); audio.uiTick() }}
          >
            {name}
          </button>
        ))}
      </div>
      <div style={styles.chipRow}>
        {[
          ['Ultra', 'high'],
          ['Performance', 'low']
        ].map(([name, q]) => (
          <button
            key={q}
            style={{ ...styles.chip, ...(quality === q ? styles.chipActive : {}) }}
            onClick={() => { st.setQuality(q); audio.uiTick() }}
          >
            {name}
          </button>
        ))}
      </div>

      <Divider label="AUDIO" />
      <div style={styles.row}>
        <span style={styles.rowLabel}>Master</span>
        <input type="range" min={0} max={1} step={0.01} value={master} onChange={e => st.setMaster(parseFloat(e.target.value))} style={{ ...styles.range, flex: 1 }} />
        <button style={styles.miniBtn} onClick={() => st.toggleAudio()}>{audioEnabled ? '🔊' : '🔇'}</button>
      </div>
      <div style={styles.row}>
        <span style={styles.rowLabel}>Ambience</span>
        <input type="range" min={0} max={1} step={0.01} value={ambience} onChange={e => setAmbienceSafe(e.target.value, st)} style={{ ...styles.range, flex: 1 }} />
      </div>

      <div style={styles.panelFoot}>
        <button
          style={styles.refreshBtn}
          onClick={async () => {
            try {
              await fetchStatus()
              st.toast('Status refreshed from Shelly', 'ok')
            } catch (e) {
              st.toast(`Refresh failed — ${e.message}`, 'error')
            }
          }}
        >
          ⟳ REFRESH HARDWARE
        </button>
      </div>
      {hw.lastError && <div style={styles.errLine}>last error: {hw.lastError}</div>}
    </motion.div>
  )
}

function setAmbienceSafe(v, st) {
  st.setAmbience(parseFloat(v))
}

// ---------------------------------------------------------------------------
function Divider({ label }) {
  return (
    <div style={styles.divider}>
      <span>{label}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
function PromptBar() {
  const hovered = useStore(s => s.hovered)
  const isMobile = useStore(s => s.isMobile)
  const pending = useStore(s => s.pending)
  if (!hovered) return null
  const busy = hovered.id === 'switch-0' ? pending[0] : hovered.id === 'switch-1' ? pending[1] : false
  return (
    <AnimatePresence>
      <motion.div
        key={hovered.id + hovered.prompt}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        style={styles.prompt}
      >
        <span style={styles.keycap}>{isMobile ? 'TAP' : 'E'}</span>
        <span>{busy ? 'SENDING TO HARDWARE…' : hovered.prompt || `INSPECT ${hovered.label?.toUpperCase()}`}</span>
      </motion.div>
    </AnimatePresence>
  )
}

// ---------------------------------------------------------------------------
function InspectCard() {
  const inspect = useStore(s => s.inspect)
  if (!inspect) return null
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      style={styles.inspect}
      onClick={() => useStore.getState().setInspect(null)}
    >
      <div style={styles.inspectTitle}>{inspect.title}</div>
      <div style={styles.inspectBody}>{inspect.body}</div>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
function Hints() {
  const [show, setShow] = useState(true)
  const isMobile = useStore(s => s.isMobile)
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 14000)
    return () => clearTimeout(t)
  }, [])
  if (!show) return null
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={styles.hints}
    >
      {isMobile
        ? 'Left pad to move · drag right to look · tap objects to interact'
        : 'WASD move · Shift sprint · Mouse look · E interact · C camera mode · Esc release cursor'}
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
function Joystick() {
  const baseRef = useRef(null)
  const knobRef = useRef(null)
  const stateRef = useRef({ id: null })

  useEffect(() => {
    const base = baseRef.current
    if (!base) return
    const MAX = 46

    const set = (x, y) => {
      input.joy.x = x
      input.joy.y = y
      if (knobRef.current) knobRef.current.style.transform = `translate(${x * MAX}px, ${y * MAX}px)`
    }

    const down = e => {
      if (stateRef.current.id !== null) return
      stateRef.current.id = e.pointerId
      input.joy.active = true
      base.setPointerCapture(e.pointerId)
      move(e)
    }
    const move = e => {
      if (stateRef.current.id !== e.pointerId) return
      const r = base.getBoundingClientRect()
      let dx = e.clientX - (r.left + r.width / 2)
      let dy = e.clientY - (r.top + r.height / 2)
      const len = Math.hypot(dx, dy) || 1
      const clamped = Math.min(len, MAX)
      dx = (dx / len) * clamped
      dy = (dy / len) * clamped
      set(dx / MAX, dy / MAX)
    }
    const up = e => {
      if (stateRef.current.id !== e.pointerId) return
      stateRef.current.id = null
      input.joy.active = false
      set(0, 0)
    }

    base.addEventListener('pointerdown', down)
    base.addEventListener('pointermove', move)
    base.addEventListener('pointerup', up)
    base.addEventListener('pointercancel', up)
    return () => {
      base.removeEventListener('pointerdown', down)
      base.removeEventListener('pointermove', move)
      base.removeEventListener('pointerup', up)
      base.removeEventListener('pointercancel', up)
      input.joy.active = false
      set(0, 0)
    }
  }, [])

  return (
    <div ref={baseRef} style={styles.joyBase}>
      <div ref={knobRef} style={styles.joyKnob} />
    </div>
  )
}

// ---------------------------------------------------------------------------
function Toasts() {
  const toasts = useStore(s => s.toasts)
  return (
    <div style={styles.toasts}>
      <AnimatePresence>
        {toasts.map(t => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            style={{
              ...styles.toast,
              borderColor:
                t.kind === 'ok' ? 'rgba(90,214,125,0.55)' : t.kind === 'error' ? 'rgba(255,107,94,0.6)' : 'rgba(140,160,200,0.4)'
            }}
          >
            <span
              style={{
                ...styles.toastDot,
                background: t.kind === 'ok' ? '#5ad67d' : t.kind === 'error' ? '#ff6b5e' : '#9db4e8'
              }}
            />
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------------------
const styles = {
  full: {
    position: 'fixed',
    inset: 0,
    background: '#04060a',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
    pointerEvents: 'auto'
  },
  bootSub: {
    marginTop: 10,
    fontSize: 11,
    letterSpacing: '0.5em',
    color: '#7f8798',
    marginBottom: 34
  },
  bootBarWrap: {
    width: 'min(340px, 70vw)',
    height: 2,
    background: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    overflow: 'hidden'
  },
  bootBar: {
    height: '100%',
    background: `linear-gradient(90deg, #e8c88a, ${GOLD})`,
    transition: 'width 0.2s ease'
  },
  bootLabel: {
    marginTop: 14,
    fontSize: 10,
    letterSpacing: '0.3em',
    color: '#5d6575',
    fontFamily: 'ui-monospace, monospace'
  },

  introTop: {
    position: 'absolute',
    top: 18,
    right: 18,
    display: 'flex',
    gap: 10,
    pointerEvents: 'auto'
  },
  ghostBtn: {
    background: 'rgba(10,12,18,0.55)',
    border: '1px solid rgba(255,255,255,0.18)',
    color: '#d7dbe3',
    fontSize: 10.5,
    letterSpacing: '0.22em',
    padding: '9px 14px',
    borderRadius: 7,
    cursor: 'pointer',
    backdropFilter: 'blur(8px)'
  },
  skipBtn: {
    background: 'rgba(201,168,106,0.16)',
    border: `1px solid rgba(201,168,106,0.55)`,
    color: GOLD,
    fontSize: 10.5,
    fontWeight: 700,
    letterSpacing: '0.22em',
    padding: '9px 16px',
    borderRadius: 7,
    cursor: 'pointer'
  },
  introTag: {
    marginTop: 18,
    fontSize: 12,
    letterSpacing: '0.55em',
    color: '#aab2c2'
  },
  introStatus: {
    marginTop: 14,
    fontSize: 9.5,
    letterSpacing: '0.3em',
    color: '#5c6474',
    fontFamily: 'ui-monospace, monospace'
  },
  introTimeline: {
    position: 'absolute',
    bottom: 34,
    left: '50%',
    transform: 'translateX(-50%)',
    width: 'min(420px, 70vw)',
    height: 1.5,
    background: 'rgba(255,255,255,0.12)'
  },
  introTimelineFill: {
    height: '100%',
    background: GOLD
  },

  statusChip: {
    position: 'absolute',
    top: 14,
    left: 14,
    display: 'flex',
    alignItems: 'center',
    gap: 9,
    padding: '9px 13px',
    background: 'rgba(8,10,15,0.72)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 9,
    backdropFilter: 'blur(10px)',
    pointerEvents: 'auto'
  },
  dot: { width: 8, height: 8, borderRadius: 8, display: 'inline-block' },
  statusText: { fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', color: '#e6e9ef' },
  statusIp: { fontSize: 10, color: '#7c8494', fontFamily: 'ui-monospace, monospace' },
  simBadge: {
    fontSize: 8.5,
    fontWeight: 800,
    letterSpacing: '0.14em',
    color: '#2a1e05',
    background: '#e8c88a',
    padding: '2.5px 6px',
    borderRadius: 4
  },
  statusAge: { fontSize: 9.5, color: '#67707f', fontFamily: 'ui-monospace, monospace' },

  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    background: 'rgba(8,10,15,0.72)',
    border: '1px solid rgba(255,255,255,0.14)',
    color: GOLD,
    fontSize: 16,
    cursor: 'pointer',
    backdropFilter: 'blur(10px)'
  },

  panel: {
    width: 314,
    maxHeight: 'calc(100vh - 90px)',
    overflowY: 'auto',
    background: 'rgba(9,11,17,0.86)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: '14px 15px',
    backdropFilter: 'blur(16px)',
    boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
    scrollbarWidth: 'thin'
  },
  panelHead: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 12
  },
  panelTitle: { fontSize: 11, fontWeight: 800, letterSpacing: '0.26em', color: '#efece4' },
  panelMono: { fontSize: 9, color: '#67707f', fontFamily: 'ui-monospace, monospace' },

  relayRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '9px 10px',
    background: 'rgba(255,255,255,0.035)',
    border: '1px solid rgba(255,255,255,0.07)',
    borderRadius: 9,
    marginBottom: 7
  },
  relayName: { fontSize: 12, fontWeight: 700, color: '#e8eaef', letterSpacing: '0.06em' },
  pending: { color: GOLD, fontSize: 10, fontWeight: 500 },
  offlineTag: { color: '#ff8d82', fontSize: 9.5, fontWeight: 500 },
  relaySub: { fontSize: 9.5, color: '#767e8e', marginTop: 2 },
  relayState: { fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', width: 30, textAlign: 'right' },
  toggle: {
    width: 48,
    height: 26,
    borderRadius: 14,
    border: '1px solid rgba(255,255,255,0.16)',
    position: 'relative',
    cursor: 'pointer',
    transition: 'background 0.25s'
  },
  knob: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 20,
    height: 20,
    borderRadius: 12,
    background: '#f5f3ee',
    transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)',
    boxShadow: '0 2px 6px rgba(0,0,0,0.4)'
  },

  divider: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    margin: '13px 0 9px',
    color: '#5e6676',
    fontSize: 8.5,
    letterSpacing: '0.3em',
    fontWeight: 700
  },
  dividerAfter: {},

  row: { display: 'flex', alignItems: 'center', gap: 9, marginBottom: 7 },
  rowLabel: { fontSize: 10.5, color: '#98a0b0', width: 62, letterSpacing: '0.08em' },
  rowValue: { fontSize: 11, color: '#efece4', fontFamily: 'ui-monospace, monospace', marginLeft: 'auto' },

  range: {
    width: '100%',
    accentColor: GOLD,
    marginBottom: 9,
    height: 3,
    cursor: 'pointer'
  },
  chipRow: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: {
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.12)',
    color: '#aeb6c4',
    fontSize: 9.5,
    letterSpacing: '0.1em',
    padding: '6px 10px',
    borderRadius: 6,
    cursor: 'pointer'
  },
  chipActive: {
    background: 'rgba(201,168,106,0.18)',
    border: 'rgba(201,168,106,0.6)',
    color: '#ecd9ad'
  },
  miniBtn: {
    background: 'transparent',
    border: 'none',
    cursor: 'pointer',
    fontSize: 14,
    padding: 0
  },
  panelFoot: { marginTop: 6 },
  refreshBtn: {
    width: '100%',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.14)',
    color: '#cfd5df',
    fontSize: 9.5,
    letterSpacing: '0.2em',
    padding: '9px',
    borderRadius: 7,
    cursor: 'pointer'
  },
  errLine: { marginTop: 8, fontSize: 9.5, color: '#ff8d82', wordBreak: 'break-word', lineHeight: 1.5 },

  prompt: {
    position: 'absolute',
    bottom: 74,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    alignItems: 'center',
    gap: 11,
    padding: '11px 18px',
    background: 'rgba(8,10,15,0.8)',
    border: '1px solid rgba(201,168,106,0.35)',
    borderRadius: 9,
    color: '#e9e6dd',
    fontSize: 11.5,
    letterSpacing: '0.2em',
    fontWeight: 600,
    backdropFilter: 'blur(10px)',
    pointerEvents: 'none',
    whiteSpace: 'nowrap'
  },
  keycap: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 26,
    height: 24,
    padding: '0 6px',
    background: 'linear-gradient(180deg,#e9d3a2,#c2a05f)',
    color: '#191407',
    borderRadius: 5,
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: '0.06em',
    boxShadow: '0 2px 0 #8a6f38'
  },

  inspect: {
    position: 'absolute',
    right: 14,
    bottom: 64,
    width: 250,
    padding: '13px 15px',
    background: 'rgba(9,11,17,0.88)',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 10,
    backdropFilter: 'blur(12px)',
    pointerEvents: 'auto',
    cursor: 'pointer'
  },
  inspectTitle: { fontSize: 11.5, fontWeight: 800, letterSpacing: '0.18em', color: GOLD, marginBottom: 6 },
  inspectBody: { fontSize: 11.5, color: '#b9c0cc', lineHeight: 1.6 },

  hints: {
    position: 'absolute',
    bottom: 16,
    left: '50%',
    transform: 'translateX(-50%)',
    fontSize: 10,
    letterSpacing: '0.14em',
    color: 'rgba(190,198,212,0.55)',
    pointerEvents: 'none',
    textAlign: 'center',
    width: '90%'
  },

  joyBase: {
    position: 'absolute',
    left: 26,
    bottom: 30,
    width: 118,
    height: 118,
    borderRadius: 60,
    background: 'rgba(10,12,18,0.4)',
    border: '1.5px solid rgba(255,255,255,0.2)',
    pointerEvents: 'auto',
    touchAction: 'none',
    backdropFilter: 'blur(6px)'
  },
  joyKnob: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 48,
    height: 48,
    marginLeft: -24,
    marginTop: -24,
    borderRadius: 26,
    background: 'rgba(233,211,162,0.85)',
    border: '1px solid rgba(255,255,255,0.5)',
    boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
    pointerEvents: 'none'
  },

  toasts: {
    position: 'fixed',
    top: 14,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    zIndex: 80,
    pointerEvents: 'none',
    width: 'min(460px, 92vw)'
  },
  toast: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '11px 15px',
    background: 'rgba(9,11,17,0.92)',
    border: '1px solid',
    borderRadius: 9,
    color: '#dfe3ea',
    fontSize: 12,
    letterSpacing: '0.03em',
    backdropFilter: 'blur(12px)',
    boxShadow: '0 14px 40px rgba(0,0,0,0.45)'
  },
  toastDot: { width: 7, height: 7, borderRadius: 7, flexShrink: 0 }
}

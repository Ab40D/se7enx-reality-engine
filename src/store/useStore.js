import { create } from 'zustand'

// debug handle (dev + automated tests)
export const storeRef = { current: null }

const isCoarse =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 1)

export const useStore = create((set, get) => ({
  // lifecycle: boot -> intro -> free
  phase: 'boot',
  setPhase: phase => set({ phase }),

  // auth (control key exchanged for a signed session token)
  token: sessionStorage.getItem('se7enx-token') || null,
  authError: null,
  setToken: token => {
    try { sessionStorage.setItem('se7enx-token', token) } catch {}
    set({ token, authError: null })
  },
  clearToken: () => {
    try { sessionStorage.removeItem('se7enx-token') } catch {}
    set({ token: null })
  },
  setAuthError: authError => set({ authError }),

  // hardware (authoritative state pushed by the backend)
  hw: {
    connected: false,
    mock: false,
    shellyIp: '192.168.1.2',
    pollIntervalMs: 2000,
    relays: { 0: { on: false, power: null }, 1: { on: false, power: null } },
    lastUpdate: 0,
    lastError: null,
    backendOk: false
  },
  applyHw: patch => set(s => ({ hw: { ...s.hw, ...patch } })),

  // command in-flight guard (prevents conflicting toggles in the UI)
  pending: { 0: false, 1: false },
  setPending: (id, v) => set(s => ({ pending: { ...s.pending, [id]: v } })),

  // toasts
  toasts: [],
  toast: (message, kind = 'info') => {
    const id = Math.random().toString(36).slice(2)
    set(s => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }))
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), kind === 'error' ? 6000 : 4200)
  },

  // interaction
  hovered: null, // { id, label, action }
  setHovered: hovered => set({ hovered }),
  inspect: null, // { title, body }
  setInspect: inspect => set({ inspect }),

  // environment
  time: 16.4, // 0..24
  setTime: time => set({ time }),
  timeAuto: false,
  toggleTimeAuto: () => set(s => ({ timeAuto: !s.timeAuto })),
  weather: 'clear', // clear | cloudy | rain | night
  setWeather: weather => {
    if (weather === 'night') set({ weather: 'clear', time: 21.3 })
    else if (weather === 'rain') set({ weather: 'rain' })
    else set({ weather })
  },

  // camera
  cameraMode: 'first', // first | orbit | cinematic
  setCameraMode: cameraMode => set({ cameraMode }),
  quality: isCoarse ? 'low' : 'high', // high | low (auto preset at boot, user override)
  setQuality: quality => set({ quality }),
  isMobile: isCoarse,

  // audio
  audioEnabled: true,
  master: 0.8,
  ambience: 0.65,
  toggleAudio: () => set(s => ({ audioEnabled: !s.audioEnabled })),
  setMaster: master => set({ master }),
  setAmbience: ambience => set({ ambience }),

  // scene state (environmental interactions — independent of relays)
  curtains: 0.3, // 0 closed .. 1 open
  setCurtains: v => set({ curtains: Math.min(1, Math.max(0, v)) }),
  toggleCurtains: () => set(s => ({ curtains: s.curtains > 0.5 ? 0.04 : 1 })),
  windowOpen: false,
  toggleWindow: () => set(s => ({ windowOpen: !s.windowOpen })),
  doorOpen: false,
  toggleDoor: () => set(s => ({ doorOpen: !s.doorOpen })),

  // UI
  showPanel: true,
  togglePanel: () => set(s => ({ showPanel: !s.showPanel })),
  introSkipped: false
}))

// debug/test handle
if (typeof window !== 'undefined') window.__SE7ENX__ = useStore

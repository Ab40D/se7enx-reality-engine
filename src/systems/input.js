// Mutable input state shared between HUD visuals and camera controls.
// Kept out of React state on purpose (per-frame updates, zero re-renders).
export const input = {
  keys: new Set(),
  joy: { active: false, pointerId: null, ox: 0, oy: 0, x: 0, y: 0 }, // x,y in -1..1
  look: { active: false, pointerId: null, lastX: 0, lastY: 0, dx: 0, dy: 0 },
  taps: [], // queued NDC taps [{x, y}]
  pointerLocked: false
}

export const KEY_BINDINGS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  interact: ['KeyE']
}

export function isTouchDevice() {
  return typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 1)
}

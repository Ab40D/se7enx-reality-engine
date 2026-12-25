// SE7ENX layout — metric dimensions, collision AABBs (XZ), interactable registry.

export const ROOM = {
  W: 7.0,          // interior width  (X):  -3.5 .. 3.5
  D: 5.4,          // interior depth  (Z):  -2.7 .. 2.7
  H: 3.2,          // interior height (Y):   0 .. 3.2
  WALL: 0.2,       // wall thickness
  SILL: 0.12,      // window sill height
  HEAD: 3.02       // window head height
}

export const HALF_W = ROOM.W / 2   // 3.5
export const HALF_D = ROOM.D / 2   // 2.7

// window wall (south, z = +HALF_D): three bays
export const WIN = {
  xMin: -3.2,
  xMax: 3.2,
  bays: [-3.2, -1.0667, 1.0667, 3.2], // mullion x positions
  transom: 2.18
}

// door wall (west, x = -HALF_W)
export const DOOR = {
  zMin: -0.45,
  zMax: 0.55,
  h: 2.16,
  hingeZ: -0.45
}

// double wall switch beside the door (the SE7ENX control point)
export const SWITCH_POS = [-HALF_W + 0.02, 1.12, 1.02] // x, y, z — plate faces +X
export const OUTLET_POS = [-HALF_W + 0.02, 0.3, -1.6]
export const OUTLET_POS2 = [HALF_W - 0.02, 0.3, -1.9]

// furniture footprints [minX, minZ, maxX, maxZ] — collision (inflated by player radius later)
// rug is intentionally NOT a collider (walkable textile)
export const COLLIDERS = [
  [-2.15, -2.7, -0.25, -0.62],   // bed
  [-2.9, -2.55, -2.35, -2.05],   // nightstand
  [2.6, -0.25, 3.5, 1.35],       // desk
  [2.0, 0.15, 2.5, 0.75],        // chair
  [1.5, 1.98, 3.3, 2.7],         // window seat bench
  [-3.3, 1.85, -2.75, 2.45],     // plant pot
  [3.0, -2.5, 3.4, -1.9]         // shelf unit base
]

export const PLAYER = { radius: 0.34, height: 1.62, speed: 2.6, sprint: 4.4 }

// spawn point (after intro): near door side, facing the room
export const SPAWN = { pos: [0.6, PLAYER.height, 0.9], yaw: Math.PI * 0.78 }

// ---------------------------------------------------------------------------
// Interactable registry — components register their meshes on mount.
// ---------------------------------------------------------------------------
export const interactables = [] // { obj, id, label, prompt, kind, onInteract }

export function registerInteractable(entry) {
  interactables.push(entry)
  return () => {
    const i = interactables.indexOf(entry)
    if (i >= 0) interactables.splice(i, 1)
  }
}

export function findInteractable(object) {
  let o = object
  while (o) {
    const hit = interactables.find(e => e.obj === o || e.obj === o.userData?.root)
    if (hit) return hit
    if (o.userData?.interactId) {
      return interactables.find(e => e.id === o.userData.interactId) || null
    }
    o = o.parent
  }
  return null
}

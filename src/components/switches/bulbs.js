// Shared registry of emissive bulb materials — the lighting rig drives these
// so every bulb in the scene responds smoothly to the confirmed relay state.
export const bulbs = {
  pendant: [],   // ceiling cluster (Lamp 01)
  recessed: [],  // ceiling downlights (Lamp 01)
  desk: null,    // desk lamp (Lamp 02)
  floor: null,   // floor lamp (Lamp 02)
  sconce: []     // wall sconces (Lamp 02)
}

export function registerBulb(key, mat) {
  if (Array.isArray(bulbs[key])) {
    bulbs[key].push(mat)
    return () => {
      const i = bulbs[key].indexOf(mat)
      if (i >= 0) bulbs[key].splice(i, 1)
    }
  }
  bulbs[key] = mat
  return () => {
    if (bulbs[key] === mat) bulbs[key] = null
  }
}

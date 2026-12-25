// Cinematic introduction — dark screen -> logo (overlay) -> approach the tower
// -> through the glazing -> the room reveals itself -> seamless hand-off to
// first-person controls. Camera path uses Catmull-Rom with eased timing.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../../store/useStore'
import { SPAWN, HALF_W, HALF_D } from '../../layout'

const DURATION = 13.5 // seconds

// path: street level approach -> rise to our floor -> through the glass -> settle
const POS_PTS = [
  [18, 2.2, 46],
  [10, 4.5, 30],
  [4, 6.5, 18],
  [1.2, 5.2, 10],
  [0.4, 3.4, 6.2],
  [0.1, 2.0, 4.0],
  [0.05, 1.78, 2.55],   // at the glass
  [0.2, 1.7, 1.9],      // through it
  [0.45, 1.64, 1.35],
  [0.6, 1.62, 0.95]     // settle at spawn
]

const LOOK_PTS = [
  [0, 6, 3],            // facade
  [0, 4, 3],
  [0, 2.4, 3],
  [0, 1.7, 1.5],        // through window into room
  [-0.6, 1.4, -0.6],    // reveal interior
  [-1.2, 1.3, -1.0],
  [-1.4, 1.25, -0.8],
  [-1.5, 1.25, -0.4],
  [-2.4, 1.2, 0.4],     // glance toward the wall switch
  [-3.4, 1.1, 1.0]
]

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function IntroCam({ onDone }) {
  const { camera, gl } = useThree()
  const posCurve = useMemo(() => new THREE.CatmullRomCurve3(POS_PTS.map(p => new THREE.Vector3(...p)), false, 'centripetal'), [])
  const lookCurve = useMemo(() => new THREE.CatmullRomCurve3(LOOK_PTS.map(p => new THREE.Vector3(...p)), false, 'centripetal'), [])
  const start = useRef(0)
  const done = useRef(false)
  const lookAt = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    done.current = false
    start.current = 0
    gl.toneMappingExposure = 0.02
    return () => {}
  }, [gl])

  useFrame((state, dt) => {
    if (done.current) return
    if (!start.current) start.current = state.clock.elapsedTime
    const raw = (state.clock.elapsedTime - start.current) / DURATION
    const t = THREE.MathUtils.clamp(raw, 0, 1)
    const e = easeInOut(t)

    posCurve.getPoint(e, camera.position)
    lookCurve.getPoint(THREE.MathUtils.clamp(e * 1.02, 0, 1), lookAt)
    camera.lookAt(lookAt)

    // exposure: near-black -> full as we pass through the glass
    const reveal = THREE.MathUtils.smoothstep(t, 0.42, 0.78)
    gl.toneMappingExposure = 0.02 + reveal * 1.13

    // gentle roll for a filmic feel
    camera.rotation.z = Math.sin(t * Math.PI) * 0.015

    if (raw >= 1 && !done.current) {
      done.current = true
      finish()
    }
  })

  function finish() {
    if (done.current && useStore.getState().phase !== 'free') {
      // place camera exactly at spawn for a seamless hand-off
      camera.position.set(...SPAWN.pos)
      camera.rotation.set(0, SPAWN.yaw, 0, 'YXZ')
      gl.toneMappingExposure = 0.9
      onDone?.()
    }
  }

  // skip support
  useEffect(() => {
    const skip = () => {
      if (!done.current) {
        done.current = true
        finish()
      }
    }
    window.addEventListener('se7enx-skip-intro', skip)
    return () => window.removeEventListener('se7enx-skip-intro', skip)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}

export function skipIntro() {
  window.dispatchEvent(new Event('se7enx-skip-intro'))
}

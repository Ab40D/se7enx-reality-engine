// Camera controller — first-person (desktop pointer-lock + mobile touch),
// orbit mode, cinematic drift mode. Includes collision, head-bob, footsteps,
// center-ray interaction with subtle hover highlight + prompt.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls } from '@react-three/drei'
import { useStore } from '../../store/useStore'
import { audio } from '../../systems/audio/audio'
import { input, KEY_BINDINGS, isTouchDevice } from '../../systems/input'
import { COLLIDERS, PLAYER, SPAWN, interactables, findInteractable, HALF_W, HALF_D } from '../../layout'

const REACH = 3.2

export function Controls({ enabled }) {
  const cameraMode = useStore(s => s.cameraMode)
  if (!enabled) return null
  if (cameraMode === 'orbit') return <OrbitRig />
  if (cameraMode === 'cinematic') return <CinematicRig />
  return <FirstPerson />
}

// ---------------------------------------------------------------------------
function OrbitRig() {
  return (
    <OrbitControls
      makeDefault
      target={[0, 1.3, 0]}
      minDistance={1.2}
      maxDistance={10}
      maxPolarAngle={Math.PI * 0.62}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
    />
  )
}

// ---------------------------------------------------------------------------
function CinematicRig() {
  const { camera } = useThree()
  useFrame(state => {
    const t = state.clock.elapsedTime * 0.11
    const r = 2.6 + Math.sin(t * 0.6) * 0.8
    camera.position.set(Math.sin(t) * r, 1.5 + Math.sin(t * 0.7) * 0.35, Math.cos(t) * r * 0.75)
    camera.lookAt(0, 1.25, -0.3)
  })
  return null
}

// ---------------------------------------------------------------------------
function FirstPerson() {
  const { camera, gl } = useThree()
  const isMobile = useMemo(isTouchDevice, [])
  const yaw = useRef(SPAWN.yaw)
  const pitch = useRef(-0.04)
  const vel = useRef(new THREE.Vector3())
  const pos = useRef(new THREE.Vector3(...SPAWN.pos))
  const bobPhase = useRef(0)
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const tmp2 = useMemo(() => new THREE.Vector3(), [])
  const hoveredRef = useRef(null)
  const lastHoverId = useRef(null)

  // debug handles for automated gallery/tests
  useEffect(() => {
    window.__LOOK__ = (y, p) => {
      yaw.current = y
      pitch.current = p ?? pitch.current
    }
    window.__POS__ = (x, y, z) => pos.current.set(x, y ?? PLAYER.height, z)
    return () => {
      delete window.__LOOK__
      delete window.__POS__
    }
  }, [])

  // spawn / reset when entering free mode (adopt current camera pose if it is
  // already inside the room — e.g. returning from orbit mode)
  useEffect(() => {
    const p = camera.position
    const inside =
      Math.abs(p.x) < HALF_W - 0.2 && Math.abs(p.z) < HALF_D - 0.2 && p.y > 0.5 && p.y < 3
    if (inside) {
      pos.current.set(p.x, PLAYER.height, p.z)
      yaw.current = camera.rotation.y
      pitch.current = THREE.MathUtils.clamp(camera.rotation.x, -1.3, 1.3)
    } else {
      pos.current.set(...SPAWN.pos)
      yaw.current = SPAWN.yaw
      pitch.current = -0.04
    }
    vel.current.set(0, 0, 0)
  }, [])

  // ---- desktop: pointer lock ---------------------------------------------
  useEffect(() => {
    if (isMobile) return
    const el = gl.domElement
    const onMove = e => {
      if (document.pointerLockElement !== el) return
      yaw.current -= e.movementX * 0.0022
      pitch.current = THREE.MathUtils.clamp(pitch.current - e.movementY * 0.0022, -1.35, 1.35)
    }
    const onClick = () => {
      if (document.pointerLockElement === el) {
        tryInteract()
      } else {
        el.requestPointerLock?.()
      }
    }
    const onLockChange = () => {
      input.pointerLocked = document.pointerLockElement === el
    }
    document.addEventListener('mousemove', onMove)
    el.addEventListener('click', onClick)
    document.addEventListener('pointerlockchange', onLockChange)
    return () => {
      document.removeEventListener('mousemove', onMove)
      el.removeEventListener('click', onClick)
      document.removeEventListener('pointerlockchange', onLockChange)
      if (document.pointerLockElement === el) document.exitPointerLock?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile])

  // ---- keyboard ------------------------------------------------------------
  useEffect(() => {
    const down = e => {
      if (e.repeat) return
      input.keys.add(e.code)
      if (KEY_BINDINGS.interact.includes(e.code)) tryInteract()
      if (e.code === 'KeyC') {
        const st = useStore.getState()
        st.setCameraMode(st.cameraMode === 'first' ? 'orbit' : 'first')
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
    }
    const up = e => input.keys.delete(e.code)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      input.keys.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- touch: look + tap-to-interact (joystick handled via input.joy) ------
  useEffect(() => {
    if (!isMobile) return
    const el = gl.domElement
    let lookId = null
    let sx = 0
    let sy = 0
    let moved = 0
    const onDown = e => {
      if (lookId === null && e.clientX >= window.innerWidth * 0.38) {
        lookId = e.pointerId
        sx = e.clientX
        sy = e.clientY
        input.look.lastX = e.clientX
        input.look.lastY = e.clientY
        moved = 0
        input.look.active = true
      }
    }
    const onMove = e => {
      if (e.pointerId !== lookId) return
      const dx = e.clientX - input.look.lastX
      const dy = e.clientY - input.look.lastY
      input.look.lastX = e.clientX
      input.look.lastY = e.clientY
      moved += Math.abs(dx) + Math.abs(dy)
      yaw.current -= dx * 0.005
      pitch.current = THREE.MathUtils.clamp(pitch.current - dy * 0.005, -1.35, 1.35)
    }
    const onUp = e => {
      if (e.pointerId !== lookId) return
      lookId = null
      input.look.active = false
      // tap (not a drag) => interact with what's under the finger
      if (moved < 12) {
        const ndc = {
          x: (sx / window.innerWidth) * 2 - 1,
          y: -(sy / window.innerHeight) * 2 + 1
        }
        interactAt(ndc)
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile])

  // ---- helpers -------------------------------------------------------------
  function rayFromCenter(target = new THREE.Vector2(0, 0)) {
    raycaster.setFromCamera(target, camera)
    raycaster.far = REACH
    const objs = interactables.map(e => e.obj).filter(Boolean)
    const hits = raycaster.intersectObjects(objs, true)
    if (!hits.length) return null
    return findInteractable(hits[0].object)
  }

  function interactAt(ndc) {
    const hit = rayFromCenter(new THREE.Vector2(ndc.x, ndc.y))
    if (hit?.onInteract) hit.onInteract()
    else if (hit?.kind === 'inspect') showInspect(hit)
  }

  function tryInteract() {
    const hit = hoveredRef.current
    if (!hit) return
    if (hit.onInteract) hit.onInteract()
    else if (hit.kind === 'inspect') showInspect(hit)
  }

  function showInspect(hit) {
    useStore.getState().setInspect({ title: hit.label, body: hit.body || '' })
    audio.uiTick()
  }

  // ---- per-frame update ----------------------------------------------------
  useFrame((state, dtRaw) => {
    if (typeof window !== 'undefined') window.__FPS__ = (window.__FPS__ || 0) + 1
    const dt = Math.min(dtRaw, 0.05)
    const st = useStore.getState()

    // desired direction from keys / joystick
    let ix = 0
    let iz = 0
    const k = input.keys
    if (k.has('KeyW') || k.has('ArrowUp')) iz -= 1
    if (k.has('KeyS') || k.has('ArrowDown')) iz += 1
    if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1
    if (k.has('KeyD') || k.has('ArrowRight')) ix += 1
    if (input.joy.active) {
      ix += input.joy.x
      iz += input.joy.y
    }
    const len = Math.hypot(ix, iz)
    if (len > 1) { ix /= len; iz /= len }

    const sprint = k.has('ShiftLeft') || k.has('ShiftRight') || (input.joy.active && Math.hypot(input.joy.x, input.joy.y) > 0.92)
    const speed = sprint ? PLAYER.sprint : PLAYER.speed

    // camera-space movement
    const sin = Math.sin(yaw.current)
    const cos = Math.cos(yaw.current)
    const desiredX = (ix * cos - iz * sin) * speed
    const desiredZ = (-ix * sin - iz * cos) * speed
    // accelerate / glide
    vel.current.x = THREE.MathUtils.damp(vel.current.x, desiredX, 9, dt)
    vel.current.z = THREE.MathUtils.damp(vel.current.z, desiredZ, 9, dt)

    const moving = Math.hypot(vel.current.x, vel.current.z) > 0.35

    // integrate with collision (axis-separated slide)
    const nextX = pos.current.x + vel.current.x * dt
    const nextZ = pos.current.z + vel.current.z * dt
    pos.current.x = resolveAxis(nextX, pos.current.z, true)
    pos.current.z = resolveAxis(pos.current.x, nextZ, false)

    // head bob + footsteps
    if (moving) {
      bobPhase.current += dt * (sprint ? 11 : 8)
      if (Math.sin(bobPhase.current) > 0.96) audio.footstep(sprint)
    } else {
      bobPhase.current *= 0.9
    }
    const bob = moving ? Math.sin(bobPhase.current) * 0.022 : 0
    const breathe = Math.sin(state.clock.elapsedTime * 1.4) * 0.006

    camera.position.set(pos.current.x, PLAYER.height + bob + breathe, pos.current.z)
    camera.rotation.order = 'YXZ'
    camera.rotation.y = yaw.current
    camera.rotation.x = pitch.current
    camera.rotation.z = moving ? Math.sin(bobPhase.current * 0.5) * 0.004 : 0

    // ---- hover raycast (center of screen) ---------------------------------
    const hit = rayFromCenter()
    hoveredRef.current = hit
    const id = hit ? hit.id : null
    if (id !== lastHoverId.current) {
      lastHoverId.current = id
      const s = useStore.getState()
      if (id) {
        s.setHovered({ id: hit.id, label: hit.label, prompt: hit.prompt, kind: hit.kind })
        if (hit.kind !== 'switch') audio.uiTick()
      } else {
        s.setHovered(null)
        s.setInspect(null)
      }
    } else if (id && hit) {
      // keep prompt text fresh (e.g. ON/OFF label after toggle)
      const cur = useStore.getState().hovered
      if (cur && cur.prompt !== hit.prompt) useStore.getState().setHovered({ ...cur, prompt: hit.prompt })
    }

    // queued taps from the HUD
    while (input.taps.length) {
      const t = input.taps.shift()
      interactAt(t)
    }
  })

  // slide along AABBs: move X or Z, push out of any collider we'd penetrate
  function resolveAxis(x, z, isX) {
    const r = PLAYER.radius
    let nx = x
    let nz = z
    // room bounds (keep inside interior)
    nx = THREE.MathUtils.clamp(nx, -HALF_W + r, HALF_W - r)
    nz = THREE.MathUtils.clamp(nz, -HALF_D + r, HALF_D - r)
    for (const [minX, minZ, maxX, maxZ] of COLLIDERS) {
      const bx0 = minX - r
      const bx1 = maxX + r
      const bz0 = minZ - r
      const bz1 = maxZ + r
      if (nx > bx0 && nx < bx1 && nz > bz0 && nz < bz1) {
        if (isX) {
          // pushing in X: eject to nearest X face, keep z
          nx = x <= (bx0 + bx1) / 2 ? bx0 : bx1
          vel.current.x = 0
        } else {
          nz = z <= (bz0 + bz1) / 2 ? bz0 : bz1
          vel.current.z = 0
        }
      }
    }
    return isX ? nx : nz
  }

  return null
}

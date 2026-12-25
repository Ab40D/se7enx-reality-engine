// Room architecture: thick walls, floor, ceiling, cornice, baseboards,
// floor-to-ceiling windows with frames + glass, curtains, door, outlets, art.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../../store/useStore'
import { audio } from '../../systems/audio/audio'
import { ROOM, WIN, DOOR, registerInteractable, interactables } from '../../layout'
import { woodFloor, plaster, marble, fabric, rug as rugTex, curtain as curtainTex, art as artTex, noiseBump } from '../../textures/procedural'

const HW = ROOM.W / 2 + 0.1 // 3.6 outer half-width
const HD = ROOM.D / 2 + 0.1 // 2.8 outer half-depth

export function Room() {
  const plasterTx = useMemo(() => plaster(512, '#e4e0d8'), [])
  const plasterDark = useMemo(() => plaster(512, '#d9d4cb'), [])
  const wood = useMemo(() => woodFloor(1024, 8, { h: 34, s: 26, l: 66 }), [])
  const marbleTx = useMemo(() => marble(1024), [])
  const bump = useMemo(() => noiseBump(256, 1), [])
  const artTx = useMemo(() => artTex(512, 0), [])
  const artTx2 = useMemo(() => artTex(512, 1), [])
  const rugTx = useMemo(() => rugTex(512), [])

  const wallMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: plasterTx.map, roughness: 0.94, metalness: 0 })
    m.map.repeat.set(3, 1.4)
    return m
  }, [plasterTx])

  const accentMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: marbleTx.map, roughness: 0.5, metalness: 0.02 }),
    [marbleTx]
  )

  const floorMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: wood.map, roughness: 0.62, metalness: 0.02 })
    m.map.repeat.set(2.2, 2.2)
    m.bumpMap = bump
    m.bumpScale = 0.012
    return m
  }, [wood, bump])

  const concreteSide = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b9b6b0', roughness: 0.95 }), [])

  // curtain panel geometry with fabric folds
  const sheerGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(3.3, 2.86, 48, 6)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const fold = Math.sin(x * 7.5) * 0.045 + Math.sin(x * 17 + 1.4) * 0.018
      pos.setZ(i, fold * (1 - Math.abs(y / 1.43) * 0.25))
    }
    g.computeVertexNormals()
    return g
  }, [])

  const drapeGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.15, 2.9, 26, 6)
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      pos.setZ(i, Math.sin(x * 11) * 0.06 + Math.sin(x * 23) * 0.025)
    }
    g.computeVertexNormals()
    return g
  }, [])

  const curtainTx = useMemo(() => curtainTex(512), [])

  return (
    <group>
      {/* ---------- floor slab (top = wood, sides = concrete) ---------- */}
      <mesh position={[0, -0.1, 0]} receiveShadow>
        <boxGeometry args={[HW * 2, 0.2, HD * 2]} />
        <primitive object={floorMat} attach="material-2" />
        <primitive object={concreteSide} attach="material-0" />
        <primitive object={concreteSide} attach="material-1" />
        <primitive object={concreteSide} attach="material-3" />
        <primitive object={concreteSide} attach="material-4" />
        <primitive object={concreteSide} attach="material-5" />
      </mesh>

      {/* ---------- ceiling (underside = plaster) ---------- */}
      <mesh position={[0, 3.3, 0]} receiveShadow>
        <boxGeometry args={[HW * 2, 0.2, HD * 2]} />
        <primitive object={wallMat} attach="material-0" />
        <primitive object={wallMat} attach="material-1" />
        <primitive object={concreteSide} attach="material-2" />
        <primitive object={wallMat} attach="material-3" />
        <primitive object={wallMat} attach="material-4" />
        <primitive object={wallMat} attach="material-5" />
      </mesh>

      {/* ---------- cornice (cove detail) ---------- */}
      {[
        { p: [0, 3.13, ROOM.D / 2 - 0.035], s: [ROOM.W, 0.14, 0.07] },
        { p: [0, 3.13, -ROOM.D / 2 + 0.035], s: [ROOM.W, 0.14, 0.07] },
        { p: [-ROOM.W / 2 + 0.035, 3.13, 0], s: [0.07, 0.14, ROOM.D] },
        { p: [ROOM.W / 2 - 0.035, 3.13, 0], s: [0.07, 0.14, ROOM.D] }
      ].map((c, i) => (
        <mesh key={i} position={c.p} material={wallMat} castShadow={false} receiveShadow>
          <boxGeometry args={c.s} />
        </mesh>
      ))}

      {/* ---------- baseboards ---------- */}
      {[
        { p: [0, 0.045, ROOM.D / 2 - 0.012], s: [ROOM.W, 0.09, 0.024] },
        { p: [0, 0.045, -ROOM.D / 2 + 0.012], s: [ROOM.W, 0.09, 0.024] },
        { p: [-ROOM.W / 2 + 0.012, 0.045, 0], s: [0.024, 0.09, ROOM.D] },
        { p: [ROOM.W / 2 - 0.012, 0.045, 0], s: [0.024, 0.09, ROOM.D] }
      ].map((b, i) => (
        <mesh key={i} position={b.p} material={wallMat} receiveShadow>
          <boxGeometry args={b.s} />
        </mesh>
      ))}

      {/* ---------- NORTH wall (z = -D/2) solid, marble accent behind bed ---------- */}
      <mesh position={[0, 1.7, -ROOM.D / 2 - 0.1]} material={wallMat} receiveShadow castShadow>
        <boxGeometry args={[HW * 2, 3.4, 0.2]} />
      </mesh>
      {/* marble accent panel behind the bed */}
      <mesh position={[-1.2, 1.35, -ROOM.D / 2 + 0.012]} material={accentMat} receiveShadow>
        <boxGeometry args={[2.9, 2.7, 0.024]} />
      </mesh>

      {/* ---------- SOUTH wall (window wall, z = +D/2) ---------- */}
      {/* piers */}
      <mesh position={[(-HW + WIN.xMin) / 2, 1.7, ROOM.D / 2 + 0.1]} material={wallMat} receiveShadow castShadow>
        <boxGeometry args={[HW + WIN.xMin, 3.4, 0.2]} />
      </mesh>
      <mesh position={[(HW + WIN.xMax) / 2, 1.7, ROOM.D / 2 + 0.1]} material={wallMat} receiveShadow castShadow>
        <boxGeometry args={[HW - WIN.xMax, 3.4, 0.2]} />
      </mesh>
      {/* sill + header */}
      <mesh position={[0, ROOM.SILL / 2, ROOM.D / 2 + 0.1]} material={wallMat} receiveShadow>
        <boxGeometry args={[WIN.xMax - WIN.xMin, ROOM.SILL, 0.2]} />
      </mesh>
      <mesh position={[0, (ROOM.HEAD + 3.4) / 2, ROOM.D / 2 + 0.1]} material={wallMat} receiveShadow>
        <boxGeometry args={[WIN.xMax - WIN.xMin, 3.4 - ROOM.HEAD, 0.2]} />
      </mesh>
      {/* interior window sill board */}
      <mesh position={[0, ROOM.SILL + 0.015, ROOM.D / 2 - 0.04]} material={wallMat} castShadow receiveShadow>
        <boxGeometry args={[WIN.xMax - WIN.xMin + 0.1, 0.03, 0.13]} />
      </mesh>

      {/* ---------- WEST wall (x = -W/2) with door opening ---------- */}
      <mesh position={[-ROOM.W / 2 - 0.1, 1.7, (-(HD) + DOOR.zMin) / 2]} material={wallMat} receiveShadow castShadow>
        <boxGeometry args={[0.2, 3.4, HD + DOOR.zMin]} />
      </mesh>
      <mesh position={[-ROOM.W / 2 - 0.1, 1.7, (HD + DOOR.zMax) / 2]} material={wallMat} receiveShadow castShadow>
        <boxGeometry args={[0.2, 3.4, HD - DOOR.zMax]} />
      </mesh>
      <mesh position={[-ROOM.W / 2 - 0.1, (DOOR.h + 3.4) / 2, (DOOR.zMin + DOOR.zMax) / 2]} material={wallMat} receiveShadow>
        <boxGeometry args={[0.2, 3.4 - DOOR.h, DOOR.zMax - DOOR.zMin]} />
      </mesh>

      {/* ---------- EAST wall (x = +W/2) solid ---------- */}
      <mesh position={[ROOM.W / 2 + 0.1, 1.7, 0]} material={wallMat} receiveShadow castShadow>
        <boxGeometry args={[0.2, 3.4, HD * 2]} />
      </mesh>

      {/* ---------- WINDOW FRAME + GLASS ---------- */}
      <WindowAssembly />

      {/* ---------- CURTAINS ---------- */}
      <Curtains sheerGeo={sheerGeo} drapeGeo={drapeGeo} tx={curtainTx} />

      {/* ---------- DOOR ---------- */}
      <Door />

      {/* ---------- OUTLETS (EU Type E style) ---------- */}
      <Outlet position={[-ROOM.W / 2 + 0.013, 0.3, -1.6]} rotation={[0, Math.PI / 2, 0]} />
      <Outlet position={[ROOM.W / 2 - 0.013, 0.3, -1.9]} rotation={[0, -Math.PI / 2, 0]} />
      <Outlet position={[-ROOM.W / 2 + 0.013, 0.3, 1.6]} rotation={[0, Math.PI / 2, 0]} />

      {/* ---------- ART ---------- */}
      {/* above bed (north wall) */}
      <group position={[-1.2, 2.0, -ROOM.D / 2 + 0.04]}>
        <mesh castShadow>
          <boxGeometry args={[1.24, 0.86, 0.04]} />
          <meshStandardMaterial color="#1d1c1a" roughness={0.5} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0, 0.024]}>
          <planeGeometry args={[1.12, 0.74]} />
          <meshStandardMaterial map={artTx.map} roughness={0.85} />
        </mesh>
      </group>
      {/* east wall near desk */}
      <group position={[ROOM.W / 2 - 0.04, 2.1, -1.6]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.7, 0.9, 0.035]} />
          <meshStandardMaterial color="#2a2825" roughness={0.55} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0, 0.022]}>
          <planeGeometry args={[0.6, 0.8]} />
          <meshStandardMaterial map={artTx2.map} roughness={0.85} />
        </mesh>
      </group>

      {/* ---------- RUG ---------- */}
      <mesh position={[-0.7, 0.009, -0.5]} rotation={[-Math.PI / 2, 0, 0.06]} receiveShadow>
        <planeGeometry args={[2.7, 1.8]} />
        <meshStandardMaterial map={rugTx.map} roughness={0.98} />
      </mesh>

      {/* ---------- CURTAIN RAIL ---------- */}
      <mesh position={[0, 3.07, ROOM.D / 2 - 0.13]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 6.6, 10]} />
        <meshStandardMaterial color="#8d8d90" roughness={0.35} metalness={0.85} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
function WindowAssembly() {
  const windowOpen = useStore(s => s.windowOpen)
  const paneRef = useRef()
  const paneHit = useRef()

  useEffect(() => {
    const obj = paneHit.current
    if (!obj) return
    obj.userData.interactId = 'window'
    const unreg = registerInteractable({
      obj,
      id: 'window',
      kind: 'toggle',
      label: 'Window',
      prompt: useStore.getState().windowOpen ? 'PRESS E TO CLOSE WINDOW' : 'PRESS E TO OPEN WINDOW',
      onInteract: () => {
        const st = useStore.getState()
        st.toggleWindow()
        audio.uiTick()
        const e = interactables.find(x => x.id === 'window')
        if (e) e.prompt = st.windowOpen ? 'PRESS E TO OPEN WINDOW' : 'PRESS E TO CLOSE WINDOW'
      }
    })
    return unreg
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const frameMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#f4f3f1', roughness: 0.42, metalness: 0.08 }),
    []
  )
  const glassMat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: '#dfeaf2',
      transparent: true,
      opacity: 0.13,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
      depthWrite: false
    })
    return m
  }, [])

  const bays = WIN.bays
  const glassZ = ROOM.D / 2 + 0.1

  useFrame((_, dt) => {
    if (!paneRef.current) return
    const target = windowOpen ? -0.55 : 0
    paneRef.current.rotation.y = THREE.MathUtils.damp(paneRef.current.rotation.y, target, 5, dt)
  })

  const mullion = (x, w = 0.07) => (
    <mesh key={`m${x}`} position={[x, (ROOM.SILL + ROOM.HEAD) / 2, glassZ]} material={frameMat} castShadow>
      <boxGeometry args={[w, ROOM.HEAD - ROOM.SILL, 0.11]} />
    </mesh>
  )

  return (
    <group>
      {/* outer frame perimeter */}
      <mesh position={[(WIN.xMin + WIN.xMax) / 2, ROOM.SILL - 0.02, glassZ]} material={frameMat} castShadow>
        <boxGeometry args={[WIN.xMax - WIN.xMin + 0.1, 0.06, 0.12]} />
      </mesh>
      <mesh position={[(WIN.xMin + WIN.xMax) / 2, ROOM.HEAD + 0.02, glassZ]} material={frameMat} castShadow>
        <boxGeometry args={[WIN.xMax - WIN.xMin + 0.1, 0.06, 0.12]} />
      </mesh>
      {bays.map(x => mullion(x))}
      {/* transom bar */}
      <mesh position={[0, WIN.transom, glassZ]} material={frameMat} castShadow>
        <boxGeometry args={[WIN.xMax - WIN.xMin, 0.055, 0.1]} />
      </mesh>

      {/* fixed glass — left + middle bays */}
      <mesh position={[(-3.2 + 1.0667) / 2, (ROOM.SILL + ROOM.HEAD) / 2, glassZ + 0.01]}>
        <planeGeometry args={[1.0667 * 2 + 0.13 - 0.07, ROOM.HEAD - ROOM.SILL]} />
        <primitive object={glassMat} attach="material" />
      </mesh>

      {/* operable right bay (casement, opens outward) */}
      <group ref={paneRef} position={[1.0667, 0, glassZ]}>
        <group ref={paneHit} position={[1.0667 / 2, (ROOM.SILL + ROOM.HEAD) / 2, 0]}>
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[1.0667 - 0.07, ROOM.HEAD - ROOM.SILL]} />
            <primitive object={glassMat} attach="material" />
          </mesh>
          {/* pane frame */}
          <mesh position={[0, -(ROOM.HEAD - ROOM.SILL) / 2 + 0.025, 0]} material={frameMat} castShadow>
            <boxGeometry args={[1.0667 - 0.03, 0.05, 0.09]} />
          </mesh>
          <mesh position={[0, (ROOM.HEAD - ROOM.SILL) / 2 - 0.025, 0]} material={frameMat} castShadow>
            <boxGeometry args={[1.0667 - 0.03, 0.05, 0.09]} />
          </mesh>
          <mesh position={[-1.0667 / 2 + 0.025, 0, 0]} material={frameMat} castShadow>
            <boxGeometry args={[0.05, ROOM.HEAD - ROOM.SILL, 0.09]} />
          </mesh>
          <mesh position={[1.0667 / 2 - 0.025, 0, 0]} material={frameMat} castShadow>
            <boxGeometry args={[0.05, ROOM.HEAD - ROOM.SILL, 0.09]} />
          </mesh>
          {/* handle */}
          <mesh position={[0.4, 0.1, -0.06]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.013, 0.013, 0.11, 8]} />
            <meshStandardMaterial color="#b9b7b2" roughness={0.3} metalness={0.9} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Curtains({ sheerGeo, drapeGeo, tx }) {
  const curtains = useStore(s => s.curtains)
  const leftRef = useRef()
  const rightRef = useRef()
  const drapeL = useRef()
  const drapeR = useRef()
  const hitRef = useRef()

  useEffect(() => {
    const obj = hitRef.current
    if (!obj) return
    obj.userData.interactId = 'curtains'
    const unreg = registerInteractable({
      obj,
      id: 'curtains',
      kind: 'toggle',
      label: 'Curtains',
      prompt: 'PRESS E TO TOGGLE CURTAINS',
      onInteract: () => {
        const st = useStore.getState()
        st.toggleCurtains()
        audio.curtainSfx?.()
        audio.doorSlide(st.curtains <= 0.5)
      }
    })
    return unreg
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sheerMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: tx.map,
        transparent: true,
        opacity: 0.44,
        roughness: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false
      }),
    [tx]
  )
  const drapeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e7e4de',
        roughness: 0.96,
        side: THREE.DoubleSide
      }),
    []
  )

  useFrame((_, dt) => {
    const o = curtains
    // sheer panels gather toward the edges when open
    const lx = THREE.MathUtils.damp(leftRef.current?.position.x ?? -1.65, -1.65 - o * 1.25, 6, dt)
    if (leftRef.current) {
      leftRef.current.position.x = lx
      leftRef.current.scale.x = 1 - o * 0.72
    }
    if (rightRef.current) {
      rightRef.current.position.x = THREE.MathUtils.damp(rightRef.current.position.x, 1.65 + o * 1.25, 6, dt)
      rightRef.current.scale.x = 1 - o * 0.72
    }
    if (drapeL.current) drapeL.current.position.x = THREE.MathUtils.damp(drapeL.current.position.x, -3.15 + o * 0.35, 6, dt)
    if (drapeR.current) drapeR.current.position.x = THREE.MathUtils.damp(drapeR.current.position.x, 3.15 - o * 0.35, 6, dt)
  })

  const z = ROOM.D / 2 - 0.17
  return (
    <group position={[0, 0, z]}>
      <group ref={hitRef}>
        <mesh ref={leftRef} geometry={sheerGeo} material={sheerMat} position={[-1.65, 1.56, 0]} />
        <mesh ref={rightRef} geometry={sheerGeo} material={sheerMat} position={[1.65, 1.56, 0]} />
      </group>
      <mesh ref={drapeL} geometry={drapeGeo} material={drapeMat} position={[-3.15, 1.52, -0.03]} castShadow />
      <mesh ref={drapeR} geometry={drapeGeo} material={drapeMat} position={[3.15, 1.52, -0.03]} castShadow />
    </group>
  )
}

// ---------------------------------------------------------------------------
function Door() {
  const doorOpen = useStore(s => s.doorOpen)
  const pivot = useRef()
  const hitRef = useRef()

  useEffect(() => {
    const obj = hitRef.current
    if (!obj) return
    obj.userData.interactId = 'door'
    const unreg = registerInteractable({
      obj,
      id: 'door',
      kind: 'toggle',
      label: 'Door',
      prompt: 'PRESS E TO OPEN DOOR',
      onInteract: () => {
        const st = useStore.getState()
        st.toggleDoor()
        audio.doorSlide(st.doorOpen)
        const e = interactables.find(x => x.id === 'door')
        if (e) e.prompt = st.doorOpen ? 'PRESS E TO CLOSE DOOR' : 'PRESS E TO OPEN DOOR'
      }
    })
    return unreg
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const slabMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#e9e6e0', roughness: 0.55, metalness: 0.02 }),
    []
  )
  const metal = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#a8a5a0', roughness: 0.28, metalness: 0.92 }),
    []
  )

  useFrame((_, dt) => {
    if (!pivot.current) return
    const target = doorOpen ? 1.5 : 0
    pivot.current.rotation.y = THREE.MathUtils.damp(pivot.current.rotation.y, target, 4.5, dt)
  })

  const z0 = DOOR.zMin
  const w = DOOR.zMax - DOOR.zMin

  return (
    <group>
      {/* frame casing (interior side) */}
      <mesh position={[-ROOM.W / 2 + 0.02, DOOR.h + 0.035, (DOOR.zMin + DOOR.zMax) / 2]} material={slabMat} castShadow>
        <boxGeometry args={[0.05, 0.07, w + 0.14]} />
      </mesh>
      <mesh position={[-ROOM.W / 2 + 0.02, DOOR.h / 2, DOOR.zMin - 0.035]} material={slabMat} castShadow>
        <boxGeometry args={[0.05, DOOR.h, 0.07]} />
      </mesh>
      <mesh position={[-ROOM.W / 2 + 0.02, DOOR.h / 2, DOOR.zMax + 0.035]} material={slabMat} castShadow>
        <boxGeometry args={[0.05, DOOR.h, 0.07]} />
      </mesh>

      {/* door leaf */}
      <group ref={pivot} position={[-ROOM.W / 2 - 0.08, 0, z0]}>
        <group ref={hitRef}>
        <mesh position={[0, DOOR.h / 2 - 0.02, w / 2]} material={slabMat} castShadow receiveShadow>
          <boxGeometry args={[0.045, DOOR.h - 0.04, w - 0.02]} />
        </mesh>
        {/* recessed panels */}
        <mesh position={[0.024, DOOR.h * 0.72, w / 2]} castShadow>
          <boxGeometry args={[0.008, 0.62, w - 0.24]} />
          <meshStandardMaterial color="#f2efe9" roughness={0.6} />
        </mesh>
        <mesh position={[0.024, DOOR.h * 0.3, w / 2]} castShadow>
          <boxGeometry args={[0.008, 0.78, w - 0.24]} />
          <meshStandardMaterial color="#f2efe9" roughness={0.6} />
        </mesh>
        {/* handle */}
        <group position={[0.04, 1.04, w - 0.12]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={metal} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.02, 12]} />
          </mesh>
          <mesh position={[0.045, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={metal} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.11, 10]} />
          </mesh>
          <mesh position={[0.095, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={metal} castShadow>
            <cylinderGeometry args={[0.011, 0.011, 0.05, 10]} />
          </mesh>
        </group>
        <group position={[0.04, 1.04, 0.12]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={metal} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.02, 12]} />
          </mesh>
        </group>
        </group>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Outlet({ position, rotation }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow>
        <boxGeometry args={[0.15, 0.09, 0.016]} />
        <meshStandardMaterial color="#f5f4f1" roughness={0.45} />
      </mesh>
      {[-0.032, 0.032].map(x => (
        <mesh key={x} position={[x, 0, 0.009]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.017, 0.017, 0.006, 14]} />
          <meshStandardMaterial color="#232323" roughness={0.7} />
        </mesh>
      ))}
      {/* earth clips */}
      {[-0.032, 0.032].map(x => (
        <mesh key={`c${x}`} position={[x, 0.024, 0.009]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.006, 8]} />
          <meshStandardMaterial color="#cfd0d2" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.009]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.005, 8]} />
        <meshStandardMaterial color="#e8e8e8" roughness={0.4} />
      </mesh>
    </group>
  )
}

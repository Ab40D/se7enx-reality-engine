// Lighting engine — three independent contributions:
//   1) sun / sky (driven by environment time, never by relays)
//   2) ambient / bounce approximation
//   3) artificial fixtures bound to CONFIRMED relay states (0 = ceiling, 1 = desk/floor/sconces)
// Smoothly damped so switching feels physical, never a color swap.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../../store/useStore'
import { bulbs, registerBulb } from '../switches/bulbs'
import { ROOM } from '../../layout'

const SUN_DIST = 60

export function Lighting() {
  const sunRef = useRef()
  const hemiRef = useRef()
  const moonRef = useRef()
  const fillRef = useRef()
  const { scene } = useThree()
  const quality = useStore(s => s.quality)

  // ---- artificial light fixtures (targets come from relay state) ----------
  const pendantLight = useRef()
  const spotA = useRef()
  const spotB = useRef()
  const deskSpot = useRef()
  const floorPoint = useRef()

  const levels = useRef({ l0: 0, l1: 0 })
  const sunPos = useRef(new THREE.Vector3())
  const sunCol = useRef(new THREE.Color())

  const weather = useStore(s => s.weather)

  // shadow config
  useEffect(() => {
    const sun = sunRef.current
    if (!sun) return
    const shadow = quality === 'high'
    sun.castShadow = shadow
    if (sun.shadow) {
      sun.shadow.mapSize.set(shadow ? 2048 : 1024, shadow ? 2048 : 1024)
      sun.shadow.camera.left = -14
      sun.shadow.camera.right = 14
      sun.shadow.camera.top = 14
      sun.shadow.camera.bottom = -14
      sun.shadow.camera.near = 1
      sun.shadow.camera.far = 140
      sun.shadow.bias = -0.00015
      sun.shadow.normalBias = 0.025
    }
  }, [quality])

  // static reflection probe — keep it subtle so it doesn't wash out surfaces
  useEffect(() => {
    scene.environmentIntensity = 0.25
  }, [scene])

  // ---- sky colors from time of day ---------------------------------------
  const sky = useMemo(() => {
    const dayZen = new THREE.Color('#87b5e8')
    const dayHor = new THREE.Color('#dfeaf6')
    const setZen = new THREE.Color('#1b2c4a')
    const setHor = new THREE.Color('#f0a05a')
    const nightZen = new THREE.Color('#05070f')
    const nightHor = new THREE.Color('#141b2e')
    return { dayZen, dayHor, setZen, setHor, nightZen, nightHor }
  }, [])

  const fogCol = useRef(new THREE.Color())
  const tmpA = useMemo(() => new THREE.Color(), [])
  const tmpB = useMemo(() => new THREE.Color(), [])

  useFrame((state, dt) => {
    const { time, hw, weather: wx } = useStore.getState()
    const t = THREE.MathUtils.clamp(time, 0, 24)

    // elevation: sunrise 6h, peak 13h, sunset 19.5h
    const dayT = (t - 6) / 13.5
    const elev = Math.sin(Math.PI * THREE.MathUtils.clamp(dayT, 0, 1)) * 64 - (dayT < 0 || dayT > 1 ? 18 : 0)
    const elevRad = THREE.MathUtils.degToRad(Math.max(elev, -22))
    // azimuth sweeps east(+X) -> west(-X), biased toward +Z (south windows) at noon
    const azDeg = THREE.MathUtils.lerp(78, -78, THREE.MathUtils.clamp(dayT, 0, 1))
    const az = THREE.MathUtils.degToRad(azDeg)
    const cosE = Math.cos(elevRad)
    sunPos.current.set(Math.sin(az) * cosE, Math.sin(elevRad), Math.cos(az) * cosE).multiplyScalar(SUN_DIST)

    const daylight = THREE.MathUtils.smoothstep(Math.sin(elevRad), -0.06, 0.22)
    const sunsetness = 1 - THREE.MathUtils.smoothstep(Math.sin(elevRad), 0.05, 0.45)

    // sun color: white noon -> orange horizon
    sunCol.current.set('#fff5e6').lerp(tmpA.set('#ff9a4a'), sunsetness)
    const cloudy = wx === 'rain' ? 0.85 : wx === 'cloudy' ? 0.55 : 0
    const sunIntensity = Math.max(0, daylight) * (2.35 - cloudy * 1.7) * (wx === 'rain' ? 0.35 : 1)

    if (sunRef.current) {
      sunRef.current.position.copy(sunPos.current)
      sunRef.current.color.copy(sunCol.current)
      sunRef.current.intensity = sunIntensity
      // sun.target stays at world origin (= room centre) — no scene-graph node needed
    }

    // moon / night fill from the window side
    if (moonRef.current) {
      moonRef.current.intensity = (1 - daylight) * 0.22
      moonRef.current.position.set(18, 30, 34)
    }

    // hemisphere ambient
    if (hemiRef.current) {
      const zen = tmpA.copy(sky.nightZen).lerp(sky.dayZen, daylight)
      if (sunsetness > 0.4 && daylight > 0.05) zen.lerp(sky.setZen, sunsetness * 0.5)
      // desaturate the sky-tint slightly — pure blue ambient hue-shifts teal under ACES
      hemiRef.current.color.copy(zen).lerp(tmpB.set('#e6dfd4'), 0.75)
      hemiRef.current.intensity = 0.14 + daylight * 0.45 - cloudy * 0.1
    }

    // scene background + fog from sky colors (interior sees this through glass)
    const hor = tmpB.copy(sky.nightHor).lerp(sky.dayHor, daylight)
    if (sunsetness > 0.35 && daylight > 0.03) hor.lerp(sky.setHor, sunsetness * 0.85)
    if (wx === 'rain') hor.lerp(tmpA.set('#6d7684'), 0.55)
    else if (wx === 'cloudy') hor.lerp(tmpA.set('#aab4c0'), 0.4)
    scene.background = scene.background && scene.background.isColor ? scene.background : new THREE.Color()
    if (scene.background.isColor) scene.background.copy(hor).multiplyScalar(0.9)
    if (!scene.fog) scene.fog = new THREE.Fog(hor.clone(), 45, 340)
    if (scene.fog.color) scene.fog.color.copy(hor)

    // ---- artificial fixtures (confirmed relay states) ---------------------
    const l0 = hw.relays[0]?.on ? 1 : 0
    const l1 = hw.relays[1]?.on ? 1 : 0
    levels.current.l0 = THREE.MathUtils.damp(levels.current.l0, l0, 7, dt)
    levels.current.l1 = THREE.MathUtils.damp(levels.current.l1, l1, 7, dt)
    const L0 = levels.current.l0
    const L1 = levels.current.l1

    if (pendantLight.current) pendantLight.current.intensity = L0 * 26
    if (spotA.current) spotA.current.intensity = L0 * 6
    if (spotB.current) spotB.current.intensity = L0 * 6
    if (deskSpot.current) deskSpot.current.intensity = L1 * 15
    if (floorPoint.current) floorPoint.current.intensity = L1 * 7

    // emissive bulbs
    const setEmissive = (list, v) => {
      for (const m of list) {
        if (m) m.emissiveIntensity = THREE.MathUtils.damp(m.emissiveIntensity, v, 8, dt)
      }
    }
    setEmissive(bulbs.pendant, L0 * 2.6)
    setEmissive(bulbs.recessed, L0 * 2.4)
    setEmissive(bulbs.sconce, L1 * 2.6)
    if (bulbs.desk) bulbs.desk.emissiveIntensity = THREE.MathUtils.damp(bulbs.desk.emissiveIntensity, L1 * 3.4, 8, dt)
    if (bulbs.floor) bulbs.floor.emissiveIntensity = THREE.MathUtils.damp(bulbs.floor.emissiveIntensity, L1 * 2.8, 8, dt)

    // subtle fill so the room never goes pitch black when relays are off
    if (fillRef.current) {
      fillRef.current.intensity = 0.07 + daylight * 0.08 + L0 * 0.12 + L1 * 0.05
    }
  })

  return (
    <group>
      <directionalLight
        ref={sunRef}
        position={[30, 40, 40]}
        intensity={2.5}
        color="#fff5e6"
        castShadow
      />
      <directionalLight ref={moonRef} position={[18, 30, 34]} intensity={0.4} color="#7d93c8" />
      <hemisphereLight ref={hemiRef} intensity={0.4} color="#9dbbe0" groundColor="#756a58" />
      <ambientLight ref={fillRef} intensity={0.18} color="#eae6de" />

      {/* ---- Lamp 01: ceiling pendant cluster + recessed downlights ---- */}
      <PendantCluster />
      <RecessedLights spotA={spotA} spotB={spotB} />
      <pointLight ref={pendantLight} position={[0.7, 2.2, 0.2]} intensity={0} distance={9} decay={2} color="#ffdfae" />

      {/* ---- Lamp 02: desk lamp + floor lamp + wall sconces ---- */}
      <DeskLamp spotRef={deskSpot} />
      <pointLight ref={floorPoint} position={[3.15, 1.6, -2.2]} intensity={0} distance={6} decay={2} color="#ffd9a8" />
      <Sconces />
    </group>
  )
}

// ---------------------------------------------------------------------------
function PendantCluster() {
  const globes = useMemo(
    () => [
      { p: [0.7, 2.35, 0.1], r: 0.13, drop: 0.85 },
      { p: [0.98, 2.05, 0.32], r: 0.11, drop: 1.15 },
      { p: [0.45, 2.18, 0.38], r: 0.1, drop: 1.02 },
      { p: [0.9, 2.5, -0.12], r: 0.09, drop: 0.7 },
      { p: [0.5, 2.6, 0.05], r: 0.08, drop: 0.6 }
    ],
    []
  )
  const bulbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fff8ea',
        emissive: '#ffd9a0',
        emissiveIntensity: 0,
        toneMapped: false,
        roughness: 0.4
      }),
    []
  )
  const glassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.18,
        roughness: 0.06,
        metalness: 0,
        clearcoat: 1,
        envMapIntensity: 1.4,
        side: THREE.DoubleSide,
        depthWrite: false
      }),
    []
  )
  const cordMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.6 }), [])
  const capMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b59358', roughness: 0.3, metalness: 0.9 }), [])

  useEffect(() => registerBulb('pendant', bulbMat), [bulbMat])

  return (
    <group>
      {/* ceiling canopy */}
      <mesh position={[0.7, 3.18, 0.12]} castShadow>
        <cylinderGeometry args={[0.24, 0.26, 0.05, 24]} />
        <primitive object={capMat} attach="material" />
      </mesh>
      {globes.map((g, i) => (
        <group key={i} position={g.p}>
          {/* cord */}
          <mesh position={[0, (3.16 - g.p[1]) / 2, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 3.16 - g.p[1], 6]} />
            <primitive object={cordMat} attach="material" />
          </mesh>
          {/* brass cap */}
          <mesh position={[0, g.r * 0.75, 0]} castShadow>
            <cylinderGeometry args={[g.r * 0.32, g.r * 0.4, g.r * 0.5, 14]} />
            <primitive object={capMat} attach="material" />
          </mesh>
          {/* glass globe */}
          <mesh castShadow={false}>
            <sphereGeometry args={[g.r, 24, 18]} />
            <primitive object={glassMat} attach="material" />
          </mesh>
          {/* filament bulb */}
          <mesh>
            <sphereGeometry args={[g.r * 0.38, 14, 10]} />
            <primitive object={bulbMat} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
function RecessedLights({ spotA, spotB }) {
  const discMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f5f2ea',
        emissive: '#ffe6bd',
        emissiveIntensity: 0,
        toneMapped: false,
        roughness: 0.5
      }),
    []
  )
  useEffect(() => registerBulb('recessed', discMat), [discMat])
  const positions = [
    [-2.2, 3.18, -1.6], [-2.2, 3.18, 1.6], [2.2, 3.18, -1.6], [2.2, 3.18, 1.6], [0, 3.18, -2.0]
  ]
  return (
    <group>
      {positions.map((p, i) => (
        <group key={i} position={p}>
          <mesh>
            <cylinderGeometry args={[0.085, 0.095, 0.02, 18]} />
            <meshStandardMaterial color="#e8e5de" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.012, 0]} rotation={[Math.PI, 0, 0]}>
            <circleGeometry args={[0.075, 18]} />
            <primitive object={discMat} attach="material" />
          </mesh>
        </group>
      ))}
      {/* two soft spots aimed down */}
      <spotLight ref={spotA} position={[-2.2, 3.1, -1.6]} angle={0.9} penumbra={0.85} intensity={0} distance={7} decay={2} color="#ffe2b8" />
      <spotLight ref={spotB} position={[2.2, 3.1, 1.6]} angle={0.9} penumbra={0.85} intensity={0} distance={7} decay={2} color="#ffe2b8" />
    </group>
  )
}

// ---------------------------------------------------------------------------
function DeskLamp({ spotRef }) {
  const targetObj = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(0, -1.2, 0)
    return o
  }, [])
  useEffect(() => {
    const l = spotRef.current
    if (l) l.target = targetObj
  }, [spotRef, targetObj])
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#26282c', roughness: 0.35, metalness: 0.8 }), [])
  const shadeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2c2e33', roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide }), [])
  const bulbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fff6e2',
        emissive: '#ffd9a0',
        emissiveIntensity: 0,
        toneMapped: false,
        roughness: 0.4
      }),
    []
  )
  useEffect(() => registerBulb('desk', bulbMat), [bulbMat])

  return (
    <group position={[2.82, 0.753, 0.3]} rotation={[0, 0.6, 0]}>
      {/* base */}
      <mesh castShadow>
        <cylinderGeometry args={[0.09, 0.1, 0.02, 18]} />
        <primitive object={metal} attach="material" />
      </mesh>
      {/* lower arm */}
      <group position={[0, 0.02, 0]} rotation={[0, 0, -0.35]}>
        <mesh position={[0, 0.19, 0]} castShadow>
          <cylinderGeometry args={[0.011, 0.013, 0.38, 8]} />
          <primitive object={metal} attach="material" />
        </mesh>
        {/* joint + upper arm */}
        <group position={[0, 0.38, 0]} rotation={[0, 0, 0.95]}>
          <mesh castShadow>
            <sphereGeometry args={[0.02, 12, 10]} />
            <primitive object={metal} attach="material" />
          </mesh>
          <mesh position={[0, 0.17, 0]} castShadow>
            <cylinderGeometry args={[0.01, 0.01, 0.34, 8]} />
            <primitive object={metal} attach="material" />
          </mesh>
          {/* head */}
          <group position={[0, 0.35, 0]} rotation={[0, 0, 1.15]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.055, 0.085, 0.1, 18, 1, true]} />
              <primitive object={shadeMat} attach="material" />
            </mesh>
            <mesh position={[0, -0.02, 0]}>
              <sphereGeometry args={[0.032, 12, 10]} />
              <primitive object={bulbMat} attach="material" />
            </mesh>
            {/* spot light aimed down at the desktop (target added as child so its world matrix updates) */}
            <spotLight
              ref={spotRef}
              position={[0, -0.03, 0]}
              angle={0.75}
              penumbra={0.7}
              intensity={0}
              distance={4.5}
              decay={2}
              color="#ffe0b0"
            >
              <primitive object={targetObj} />
            </spotLight>
          </group>
        </group>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Sconces() {
  const bulbMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fff3dd',
        emissive: '#ffce92',
        emissiveIntensity: 0,
        toneMapped: false,
        roughness: 0.5
      }),
    []
  )
  useEffect(() => registerBulb('sconce', bulbMat), [bulbMat])
  const plate = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2a2c', roughness: 0.4, metalness: 0.7 }), [])
  const shade = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: 0.85, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }),
    []
  )

  return (
    <group>
      {[-2.6, 0.2].map(x => (
        <group key={x} position={[x, 2.25, -ROOM.D / 2 + 0.03]}>
          <mesh castShadow>
            <boxGeometry args={[0.09, 0.16, 0.03]} />
            <primitive object={plate} attach="material" />
          </mesh>
          <mesh position={[0, 0.05, 0.1]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.055, 0.13, 18, 1, true]} />
            <primitive object={shade} attach="material" />
          </mesh>
          <mesh position={[0, 0.04, 0.09]}>
            <sphereGeometry args={[0.028, 12, 10]} />
            <primitive object={bulbMat} attach="material" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

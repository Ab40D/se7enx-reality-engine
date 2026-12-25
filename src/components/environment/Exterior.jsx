// The outside world — layered 3D geometry seen through the glazing:
// sky, sun, clouds, stars, our tower's facade, a instanced city block,
// roads with moving cars, streetlights, trees, park, rain, distant skyline.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Sky } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../../store/useStore'
import { sunState } from './sky'
import { buildingFacade, road as roadTex, concrete, cloudSprite, softDisc, brick } from '../../textures/procedural'

const GROUND_Y = -9.6

export function Exterior({ quality }) {
  return (
    <group>
      <SkyDome />
      <Stars />
      <Clouds />
      <OurBuilding />
      <Ground />
      <City quality={quality} />
      <RoadLife />
      <Trees quality={quality} />
      <Rain />
      <DistantSkyline />
    </group>
  )
}

// ---------------------------------------------------------------------------
function SkyDome() {
  const skyRef = useRef()
  const sunRef = useRef()
  useFrame(state => {
    const { time, weather } = useStore.getState()
    const s = sunState(time, weather)
    if (skyRef.current) {
      const u = skyRef.current.material.uniforms
      u.sunPosition.value.copy(s.dir).multiplyScalar(400)
      u.turbidity.value = THREE.MathUtils.lerp(3.2, 14, s.weather === 'rain' ? 1 : s.weather === 'cloudy' ? 0.6 : s.sunsetness * 0.5)
      u.rayleigh.value = THREE.MathUtils.lerp(1.4, 4.2, Math.max(s.sunsetness, s.daylight * 0.3))
      u.mieCoefficient.value = 0.006 + s.sunsetness * 0.02
      u.mieDirectionalG.value = 0.85
    }
    if (sunRef.current) {
      sunRef.current.position.copy(s.dir).multiplyScalar(370)
      const vis = s.daylight * (1 - s.cloudCover * 0.8)
      sunRef.current.material.opacity = vis * 0.7
      sunRef.current.visible = vis > 0.01
      const sc = 16 + s.sunsetness * 20
      sunRef.current.scale.set(sc, sc, 1)
      sunRef.current.material.color.copy(s.sunColor)
    }
  })
  return (
    <group>
      <Sky ref={skyRef} distance={450} sunPosition={[40, 40, 40]} turbidity={4} rayleigh={1.6} mieCoefficient={0.006} mieDirectionalG={0.85} />
      <sprite ref={sunRef} scale={[30, 30, 1]}>
        <spriteMaterial
          map={useMemo(() => softDisc(256, 'rgba(255,244,220,1)', 'rgba(255,210,140,0)'), [])}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Stars() {
  const ref = useRef()
  const geo = useMemo(() => {
    const N = 700
    const pos = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(Math.random() * 0.92 + 0.06) // upper-ish hemisphere
      const r = 380
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      pos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 8
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  useFrame(state => {
    if (!ref.current) return
    const { time, weather } = useStore.getState()
    const s = sunState(time, weather)
    const o = Math.max(0, s.night - s.cloudCover * 0.55)
    ref.current.material.opacity = o
    ref.current.visible = o > 0.02
    ref.current.rotation.y = state.clock.elapsedTime * 0.004
  })
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial size={1.7} sizeAttenuation color="#dfe8ff" transparent opacity={0} depthWrite={false} toneMapped={false} />
    </points>
  )
}

// ---------------------------------------------------------------------------
function Clouds() {
  const group = useRef()
  const tex = useMemo(() => cloudSprite(512), [])
  const clouds = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        p: [(Math.random() - 0.5) * 700, 55 + Math.random() * 90, (Math.random() - 0.5) * 700],
        s: 90 + Math.random() * 160,
        v: 0.6 + Math.random() * 1.4,
        o: 0.35 + Math.random() * 0.5
      })),
    []
  )
  useFrame((state, dt) => {
    const { time, weather } = useStore.getState()
    const s = sunState(time, weather)
    if (!group.current) return
    const want = 0.25 + s.cloudCover * 0.75
    group.current.children.forEach((c, i) => {
      const cl = clouds[i]
      c.position.x += cl.v * dt
      if (c.position.x > 400) c.position.x = -400
      c.material.opacity = THREE.MathUtils.damp(c.material.opacity, cl.o * want, 2, dt)
      // clouds catch sunset color
      c.material.color.set('#ffffff').lerp(new THREE.Color('#ffb073'), s.sunsetness * 0.7 * s.daylight)
      if (s.weather === 'rain') c.material.color.lerp(new THREE.Color('#6a707c'), 0.7)
    })
  })
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <sprite key={i} position={c.p} scale={[c.s, c.s * 0.42, 1]}>
          <spriteMaterial map={tex} transparent opacity={c.o} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
function OurBuilding() {
  const concreteTx = useMemo(() => concrete(512), [])
  const brickTx = useMemo(() => brick(512), [])
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1a2530',
        roughness: 0.12,
        metalness: 0.75,
        envMapIntensity: 1.2
      }),
    []
  )
  const concMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: concreteTx.map, roughness: 0.9, metalness: 0.02 })
    m.map.repeat.set(6, 4)
    return m
  }, [concreteTx])
  const baseMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: brickTx.map, roughness: 0.95 })
    m.map.repeat.set(5, 1.2)
    return m
  }, [brickTx])

  // tower: x -14..14, z -20..3.1 (room sits at the south face, floor 4)
  const floors = [-3, -2, -1, 1, 2, 3] // skip 0 = our floor (real glazing)
  return (
    <group>
      {/* south curtain-wall bands per floor (glass ribbon) */}
      {floors.map(k => (
        <mesh key={k} position={[0, k * 3.2 + 1.6, 3.02]} material={glassMat} castShadow={false}>
          <boxGeometry args={[27.6, 2.5, 0.12]} />
        </mesh>
      ))}
      {/* spandrel panels at floor lines (skip floor 0 = our floor, built below) */}
      {[-3, -2, -1, 1, 2, 3].map(k => (
        <mesh key={`sp${k}`} position={[0, k * 3.2, 3.0]} material={concMat}>
          <boxGeometry args={[28, 0.7, 0.16]} />
        </mesh>
      ))}
      {/* our floor: concrete around the real window opening */}
      <mesh position={[-8.65, 1.6, 3.0]} material={concMat}>
        <boxGeometry args={[10.7, 3.2, 0.16]} />
      </mesh>
      <mesh position={[8.65, 1.6, 3.0]} material={concMat}>
        <boxGeometry args={[10.7, 3.2, 0.16]} />
      </mesh>
      <mesh position={[0, -0.4, 3.0]} material={concMat}>
        <boxGeometry args={[6.6, 0.9, 0.16]} />
      </mesh>
      <mesh position={[0, 3.4, 3.0]} material={concMat}>
        <boxGeometry args={[6.6, 0.6, 0.16]} />
      </mesh>
      {/* window reveal (depth from facade to glass) */}
      {[
        { p: [-3.32, 1.6, 2.97], s: [0.24, 3.1, 0.3] },
        { p: [3.32, 1.6, 2.97], s: [0.24, 3.1, 0.3] },
        { p: [0, 0.04, 2.97], s: [6.9, 0.24, 0.3] },
        { p: [0, 3.14, 2.97], s: [6.9, 0.24, 0.3] }
      ].map((b, i) => (
        <mesh key={`r${i}`} position={b.p} material={concMat}>
          <boxGeometry args={b.s} />
        </mesh>
      ))}
      {/* side walls */}
      <mesh position={[-14.1, 1.2, -8.5]} material={concMat} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[26, 22, 0.3]} />
      </mesh>
      <mesh position={[14.1, 1.2, -8.5]} material={concMat} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[26, 22, 0.3]} />
      </mesh>
      {/* north wall */}
      <mesh position={[0, 1.2, -20.1]} material={concMat}>
        <boxGeometry args={[28.4, 22, 0.3]} />
      </mesh>
      {/* ground-floor base (street level) */}
      <mesh position={[0, GROUND_Y + 1.6, 3.05]} material={baseMat}>
        <boxGeometry args={[28.2, 3.4, 0.5]} />
      </mesh>
      {/* roof parapet */}
      <mesh position={[0, 12.4, -8.5]} material={concMat}>
        <boxGeometry args={[28.6, 0.9, 24]} />
      </mesh>
      {/* thin vertical mullions on the ribbon windows */}
      {floors.flatMap(k =>
        [-13, -9, -5, -1, 3, 7, 11, 13].map(x => (
          <mesh key={`${k}-${x}`} position={[x, k * 3.2 + 1.6, 3.1]} material={glassMat}>
            <boxGeometry args={[0.14, 2.5, 0.06]} />
          </mesh>
        ))
      )}
    </group>
  )
}

// ---------------------------------------------------------------------------
function Ground() {
  const grass = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#5d7448'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = `hsla(${80 + Math.random() * 40}, 30%, ${28 + Math.random() * 22}%, 0.5)`
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(30, 30)
    return t
  }, [])
  const roadTx = useMemo(() => {
    const r = roadTex(1024)
    r.map.repeat.set(4, 1)
    return r
  }, [])
  const walkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9a978f', roughness: 0.95 }), [])

  return (
    <group>
      {/* grass base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y, 60]} receiveShadow>
        <planeGeometry args={[600, 500]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>
      {/* road (runs east-west in front of the building) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y + 0.01, 13]} receiveShadow>
        <planeGeometry args={[420, 9]} />
        <meshStandardMaterial map={roadTx.map} roughness={0.93} />
      </mesh>
      {/* sidewalks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y + 0.03, 7.6]} receiveShadow>
        <planeGeometry args={[420, 2.2]} />
        <primitive object={walkMat} attach="material" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y + 0.03, 18.4]} receiveShadow>
        <planeGeometry args={[420, 2.4]} />
        <primitive object={walkMat} attach="material" />
      </mesh>
      {/* plaza in front of our entrance */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y + 0.03, 4.5]} receiveShadow>
        <planeGeometry args={[24, 4]} />
        <primitive object={walkMat} attach="material" />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
function City({ quality }) {
  const buildings = useMemo(() => {
    const rng = mulberry(42)
    const list = []
    const count = quality === 'high' ? 46 : 26
    for (let i = 0; i < count; i++) {
      const zone = rng()
      let x, z
      if (zone < 0.45) {
        // across the park (far row)
        x = (rng() - 0.5) * 380
        z = 60 + rng() * 170
      } else if (zone < 0.7) {
        // flanking blocks along the street
        x = (rng() > 0.5 ? 1 : -1) * (34 + rng() * 130)
        z = 6 + rng() * 44
      } else {
        // far side streets
        x = (rng() - 0.5) * 420
        z = -60 - rng() * 120
      }
      const w = 8 + rng() * 26
      const d = 8 + rng() * 24
      const h = 12 + Math.pow(rng(), 1.6) * 110
      list.push({ x, z, w, d, h, variant: Math.floor(rng() * 3), tint: 0.82 + rng() * 0.35 })
    }
    return list
  }, [quality])

  const facades = useMemo(() => [0, 1, 2].map(v => buildingFacade(512, 13 + v * 29)), [])
  const mats = useMemo(
    () =>
      facades.map(f => {
        const m = new THREE.MeshStandardMaterial({
          map: f.map,
          emissiveMap: f.emissiveMap,
          emissive: '#ffffff',
          emissiveIntensity: 0,
          roughness: 0.78,
          metalness: 0.08
        })
        return m
      }),
    [facades]
  )
  const allMats = useMemo(() => {
    // per-building clones so window texture aspect ratios differ
    return buildings.map(b => {
      const base = mats[b.variant]
      const m = base.clone()
      m.color.setScalar(b.tint)
      m.map = base.map.clone()
      m.map.repeat.set(Math.max(1, Math.round(b.w / 5)), Math.max(2, Math.round(b.h / 4.5)))
      m.map.needsUpdate = true
      m.emissiveMap = base.emissiveMap.clone()
      m.emissiveMap.repeat.copy(m.map.repeat)
      m.emissiveMap.needsUpdate = true
      return m
    })
  }, [buildings, mats])

  let lastT = 0
  useFrame(state => {
    const t = state.clock.elapsedTime
    if (t - lastT < 0.25) return
    lastT = t
    const { time, weather } = useStore.getState()
    const s = sunState(time, weather)
    const glow = Math.max(0, s.night - 0.15) * 1.25
    for (const m of allMats) m.emissiveIntensity = glow
    for (const m of mats) m.emissiveIntensity = glow
  })

  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  useEffect(() => () => { box.dispose() }, [box])

  return (
    <group>
      {buildings.map((b, i) => (
        <mesh
          key={i}
          geometry={box}
          material={allMats[i]}
          position={[b.x, GROUND_Y + b.h / 2, b.z]}
          scale={[b.w, b.h, b.d]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
function RoadLife() {
  const cars = useMemo(() => {
    const rng = mulberry(7)
    return Array.from({ length: 9 }, (_, i) => ({
      x: (rng() - 0.5) * 300,
      dir: i % 2 === 0 ? 1 : -1,
      lane: i % 2 === 0 ? 11.2 : 14.9,
      speed: 8 + rng() * 7,
      color: ['#b8bcc2', '#2f3338', '#7d2f2f', '#274156', '#d9d4c8', '#3d5a3d'][i % 6],
      truck: rng() > 0.72
    }))
  }, [])
  const carRefs = useRef([])

  const lampMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#fff2cf', emissive: '#ffe9b0', emissiveIntensity: 0, toneMapped: false }),
    []
  )
  const poleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3c4148', roughness: 0.5, metalness: 0.7 }), [])
  const lampGeo = useMemo(() => new THREE.SphereGeometry(0.16, 10, 8), [])
  const lightA = useRef()
  const lightB = useRef()

  useFrame((state, dt) => {
    const { time, weather } = useStore.getState()
    const s = sunState(time, weather)
    const night = Math.max(0, s.night - 0.1)
    lampMat.emissiveIntensity = night * 4
    if (lightA.current) lightA.current.intensity = night * 40
    if (lightB.current) lightB.current.intensity = night * 40

    cars.forEach((c, i) => {
      const m = carRefs.current[i]
      if (!m) return
      m.position.x += c.speed * c.dir * dt
      if (m.position.x > 170) m.position.x = -170
      if (m.position.x < -170) m.position.x = 170
    })
  })

  const poles = useMemo(() => {
    const arr = []
    for (let x = -70; x <= 70; x += 14) {
      arr.push({ x, z: 18.6 })
      if (x % 28 === 0) arr.push({ x: x + 7, z: 7.4 })
    }
    return arr
  }, [])

  return (
    <group>
      {/* cars */}
      {cars.map((c, i) => (
        <group key={i} ref={el => (carRefs.current[i] = el)} position={[c.x, GROUND_Y + 0.02, c.lane]}>
          <mesh position={[0, c.truck ? 1.1 : 0.62, 0]} castShadow>
            <boxGeometry args={[c.truck ? 6.5 : 4.2, c.truck ? 1.9 : 1.1, c.truck ? 2.3 : 1.9]} />
            <meshStandardMaterial color={c.color} roughness={0.35} metalness={0.6} />
          </mesh>
          <mesh position={[c.truck ? -0.6 : -0.2, c.truck ? 2.2 : 1.32, 0]} castShadow>
            <boxGeometry args={[c.truck ? 2.6 : 2.1, c.truck ? 1.4 : 0.75, c.truck ? 2.2 : 1.75]} />
            <meshStandardMaterial color="#161a1f" roughness={0.15} metalness={0.6} />
          </mesh>
          {/* headlight (front) / taillight (rear) glow quads */}
          <mesh position={[c.dir > 0 ? 2.12 : -2.12, 0.55, 0.6]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.3, 0.18]} />
            <meshStandardMaterial color="#fff4d0" emissive="#ffe9a8" emissiveIntensity={3} toneMapped={false} />
          </mesh>
          <mesh position={[c.dir > 0 ? 2.12 : -2.12, 0.55, -0.6]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.3, 0.18]} />
            <meshStandardMaterial color="#fff4d0" emissive="#ffe9a8" emissiveIntensity={3} toneMapped={false} />
          </mesh>
          <mesh position={[c.dir > 0 ? -2.12 : 2.12, 0.55, 0.6]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.26, 0.16]} />
            <meshStandardMaterial color="#ff5a4a" emissive="#ff3b2e" emissiveIntensity={2.4} toneMapped={false} />
          </mesh>
          <mesh position={[c.dir > 0 ? -2.12 : 2.12, 0.55, -0.6]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.26, 0.16]} />
            <meshStandardMaterial color="#ff5a4a" emissive="#ff3b2e" emissiveIntensity={2.4} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* streetlights */}
      {poles.map((p, i) => (
        <group key={i} position={[p.x, GROUND_Y, p.z]}>
          <mesh position={[0, 3.2, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.1, 6.4, 8]} />
            <primitive object={poleMat} attach="material" />
          </mesh>
          <mesh position={[0, 6.3, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.05, 0.05, 1.6, 8]} />
            <primitive object={poleMat} attach="material" />
          </mesh>
          <mesh geometry={lampGeo} material={lampMat} position={[0.75, 6.25, 0]} />
        </group>
      ))}
      {/* two real lights near the view */}
      <pointLight ref={lightA} position={[-14, GROUND_Y + 6.2, 18.6]} intensity={0} distance={26} decay={2} color="#ffd9a0" />
      <pointLight ref={lightB} position={[7, GROUND_Y + 6.2, 18.6]} intensity={0} distance={26} decay={2} color="#ffd9a0" />
    </group>
  )
}

// ---------------------------------------------------------------------------
function Trees({ quality }) {
  const trees = useMemo(() => {
    const rng = mulberry(99)
    const n = quality === 'high' ? 64 : 34
    const list = []
    for (let i = 0; i < n; i++) {
      let x, z
      if (i % 3 === 0) {
        // street trees
        x = (rng() - 0.5) * 240
        z = rng() > 0.5 ? 7.9 : 18.9
      } else {
        x = (rng() - 0.5) * 300
        z = 24 + rng() * 60
      }
      const s = 0.7 + rng() * 1.1
      const hue = rng()
      list.push({ x, z, s, hue, rot: rng() * Math.PI })
    }
    return list
  }, [quality])

  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.16, 0.26, 3.2, 7), [])
  const leafGeo = useMemo(() => new THREE.IcosahedronGeometry(1.7, 1), [])
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4d3f31', roughness: 0.95 }), [])
  const leafMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3f7040', roughness: 0.92 }), [])
  const leafMat2 = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4f8447', roughness: 0.92 }), [])

  return (
    <group>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, GROUND_Y, t.z]} rotation={[0, t.rot, 0]} scale={t.s}>
          <mesh geometry={trunkGeo} material={trunkMat} position={[0, 1.6, 0]} castShadow={false} />
          <mesh geometry={leafGeo} material={i % 2 ? leafMat : leafMat2} position={[0, 4.1, 0]} scale={[1.15, 1.35, 1.15]} castShadow={false} />
          <mesh geometry={leafGeo} material={i % 3 ? leafMat2 : leafMat} position={[0.9, 3.4, 0.4]} scale={[0.7, 0.75, 0.7]} />
          <mesh geometry={leafGeo} material={leafMat} position={[-0.8, 3.6, -0.3]} scale={[0.62, 0.7, 0.62]} />
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
function Rain() {
  const ref = useRef()
  const N = 2400
  const geo = useMemo(() => {
    const pos = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 60
      pos[i * 3 + 1] = Math.random() * 34
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  const { camera } = useThree()

  useFrame((state, dt) => {
    const active = useStore.getState().weather === 'rain'
    if (ref.current) {
      ref.current.visible = active
      if (!active) return
      ref.current.position.x = camera.position.x
      ref.current.position.z = camera.position.z
      const arr = geo.attributes.position.array
      const d = Math.min(dt, 0.05)
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= 22 * d
        if (arr[i] < 0) arr[i] += 34
      }
      geo.attributes.position.needsUpdate = true
    }
  })

  return (
    <points ref={ref} geometry={geo} frustumCulled={false} visible={false}>
      <pointsMaterial size={0.15} color="#cfe0f2" transparent opacity={0.65} depthWrite={false} sizeAttenuation />
    </points>
  )
}

// ---------------------------------------------------------------------------
function DistantSkyline() {
  const skyline = useMemo(() => {
    const rng = mulberry(5)
    return Array.from({ length: 40 }, () => ({
      x: (rng() - 0.5) * 900,
      z: 300 + rng() * 160,
      w: 30 + rng() * 60,
      h: 60 + rng() * 160
    }))
  }, [])
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#2c3a52', fog: true }),
    []
  )
  const glow = useRef()
  useFrame(() => {
    const { time, weather } = useStore.getState()
    const s = sunState(time, weather)
    mat.color.copy(s.hor).multiplyScalar(0.55).lerp(new THREE.Color('#22304a'), 0.6)
    if (glow.current) {
      const target = Math.max(0, s.night - 0.2) * 0.35 * (1 - s.cloudCover * 0.7)
      glow.current.material.opacity = THREE.MathUtils.damp(glow.current.material.opacity, target, 2, 1 / 60)
    }
  })
  return (
    <group>
      {skyline.map((b, i) => (
        <mesh key={i} position={[b.x, GROUND_Y + b.h / 2, b.z]}>
          <boxGeometry args={[b.w, b.h, b.w * 0.8]} />
          <primitive object={mat} attach="material" />
        </mesh>
      ))}
      {/* horizon city glow at night */}
      <mesh ref={glow} position={[0, GROUND_Y + 30, 340]}>
        <planeGeometry args={[900, 120]} />
        <meshBasicMaterial color="#e8b06a" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

// deterministic PRNG
function mulberry(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

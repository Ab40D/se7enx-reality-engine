// Furniture with real proportions — beveled geometry, fabric/wood PBR.
import { useEffect, useMemo, useRef } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { registerInteractable } from '../../layout'
import { registerBulb } from '../switches/bulbs'
import { woodFloor, fabric, plaster, art as artTex, noiseBump } from '../../textures/procedural'

function useRegister(objRef, entry) {
  useEffect(() => {
    if (!objRef.current) return
    const e = { ...entry, obj: objRef.current }
    objRef.current.userData.interactId = entry.id
    return registerInteractable(e)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

export function Furniture() {
  const woodTx = useMemo(() => woodFloor(512, 6, { h: 30, s: 34, l: 52 }), [])
  const oakTx = useMemo(() => woodFloor(512, 5, { h: 36, s: 30, l: 64 }), [])
  const whiteFabric = useMemo(() => fabric(512, '#eceae6'), [])
  const greyFabric = useMemo(() => fabric(512, '#c2c9d2'), [])
  const darkFabric = useMemo(() => fabric(512, '#7d8590'), [])
  const bump = useMemo(() => noiseBump(256, 0.7), [])

  const darkWood = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: woodTx.map, roughness: 0.55, metalness: 0.04 })
    m.map.repeat.set(1, 1)
    return m
  }, [woodTx])
  const lightWood = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: oakTx.map, roughness: 0.6, metalness: 0.03 })
    return m
  }, [oakTx])
  const matWhite = useMemo(
    () => new THREE.MeshStandardMaterial({ map: whiteFabric.map, roughness: 0.92, bumpMap: bump, bumpScale: 0.006 }),
    [whiteFabric, bump]
  )
  const matGrey = useMemo(
    () => new THREE.MeshStandardMaterial({ map: greyFabric.map, roughness: 0.93, bumpMap: bump, bumpScale: 0.008 }),
    [greyFabric, bump]
  )
  const matDark = useMemo(
    () => new THREE.MeshStandardMaterial({ map: darkFabric.map, roughness: 0.95 }),
    [darkFabric]
  )
  const metalBlack = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.4, metalness: 0.8 }),
    []
  )

  return (
    <group>
      <Bed mats={{ darkWood, lightWood, matWhite, matGrey, matDark }} />
      <Nightstand mats={{ darkWood, matWhite }} />
      <Desk mats={{ lightWood, metalBlack }} />
      <Chair mats={{ lightWood, metalBlack }} />
      <Shelves mats={{ lightWood, metalBlack }} />
      <WindowSeat mats={{ lightWood, matGrey, matWhite, matDark }} />
      <Plant />
      <FloorLamp />
      <MiscDecor mats={{ matWhite, matGrey }} />
    </group>
  )
}

// ---------------------------------------------------------------------------
function Bed({ mats }) {
  const ref = useRef()
  useRegister(ref, {
    id: 'bed',
    kind: 'inspect',
    label: 'Bed',
    prompt: 'PRESS E TO INSPECT',
    body: 'Platform bed, oak base with upholstered headboard. Belgian linen, 180 × 200.'
  })

  return (
    <group ref={ref} position={[-1.2, 0, -1.66]}>
      {/* recessed plinth (floating look) */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.7, 0.1, 1.86]} />
        <meshStandardMaterial color="#4c433a" roughness={0.8} />
      </mesh>
      {/* platform */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow material={mats.darkWood}>
        <boxGeometry args={[1.98, 0.14, 2.14]} />
      </mesh>
      {/* mattress */}
      <RoundedBox args={[1.86, 0.28, 2.0]} radius={0.06} smoothness={3} position={[0, 0.37, 0]} castShadow receiveShadow material={mats.matWhite} />
      {/* duvet */}
      <RoundedBox args={[1.9, 0.17, 1.42]} radius={0.07} smoothness={3} position={[0, 0.55, 0.26]} rotation={[0.015, 0, 0.01]} castShadow receiveShadow material={mats.matGrey} />
      {/* folded duvet edge */}
      <RoundedBox args={[1.9, 0.1, 0.3]} radius={0.045} smoothness={3} position={[0, 0.6, -0.42]} castShadow material={mats.matWhite} />
      {/* throw across foot */}
      <RoundedBox args={[1.92, 0.07, 0.5]} radius={0.03} smoothness={3} position={[0, 0.6, 0.78]} rotation={[0, 0.03, 0.01]} castShadow material={mats.matDark} />
      {/* pillows */}
      <RoundedBox args={[0.78, 0.16, 0.44]} radius={0.07} smoothness={3} position={[-0.42, 0.6, -0.72]} rotation={[-0.5, 0.04, 0.03]} castShadow material={mats.matWhite} />
      <RoundedBox args={[0.78, 0.16, 0.44]} radius={0.07} smoothness={3} position={[0.42, 0.6, -0.72]} rotation={[-0.5, -0.05, -0.02]} castShadow material={mats.matWhite} />
      <RoundedBox args={[0.52, 0.13, 0.32]} radius={0.06} smoothness={3} position={[-0.28, 0.66, -0.56]} rotation={[-0.7, 0.1, 0]} castShadow material={mats.matGrey} />
      <RoundedBox args={[0.52, 0.13, 0.32]} radius={0.06} smoothness={3} position={[0.3, 0.66, -0.56]} rotation={[-0.66, -0.12, 0]} castShadow material={mats.matDark} />
      {/* headboard */}
      <mesh position={[0, 0.72, -1.02]} castShadow receiveShadow material={mats.matWhite}>
        <boxGeometry args={[1.96, 0.98, 0.08]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Nightstand({ mats }) {
  const ref = useRef()
  useRegister(ref, {
    id: 'nightstand',
    kind: 'inspect',
    label: 'Nightstand',
    prompt: 'PRESS E TO INSPECT',
    body: 'Solid oak nightstand with single drawer. Holds a ceramic vase and tonight’s reading.'
  })
  return (
    <group ref={ref} position={[-2.62, 0, -2.3]}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow material={mats.darkWood}>
        <boxGeometry args={[0.52, 0.4, 0.46]} />
      </mesh>
      {/* drawer front */}
      <mesh position={[0, 0.34, 0.232]} castShadow material={mats.darkWood}>
        <boxGeometry args={[0.46, 0.24, 0.012]} />
      </mesh>
      <mesh position={[0, 0.34, 0.245]}>
        <boxGeometry args={[0.44, 0.22, 0.004]} />
        <meshStandardMaterial color="#5a4c3d" roughness={0.6} />
      </mesh>
      {/* knob */}
      <mesh position={[0, 0.34, 0.256]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.014, 0.02, 10]} />
        <meshStandardMaterial color="#b0a89a" metalness={0.85} roughness={0.3} />
      </mesh>
      {/* legs */}
      {[[-0.21, -0.17], [0.21, -0.17], [-0.21, 0.17], [0.21, 0.17]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.05, z]} castShadow material={mats.darkWood}>
          <boxGeometry args={[0.05, 0.1, 0.05]} />
        </mesh>
      ))}
      {/* vase + branch */}
      <group position={[0.1, 0.5, -0.05]}>
        <mesh castShadow>
          <sphereGeometry args={[0.07, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshStandardMaterial color="#2e3238" roughness={0.35} metalness={0.1} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.055, 0.045, 0.09, 16]} />
          <meshStandardMaterial color="#2e3238" roughness={0.35} />
        </mesh>
        <group position={[0, 0.06, 0]} rotation={[0.15, 0, 0.2]}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.004, 0.006, 0.34, 6]} />
            <meshStandardMaterial color="#6b5b45" roughness={0.9} />
          </mesh>
          {[[0.04, 0.24, 0.5], [-0.05, 0.3, -0.7], [0.03, 0.33, 1.8]].map(([x, y, r], i) => (
            <mesh key={i} position={[x, y, 0]} rotation={[0.3, r, r * 0.5]} castShadow>
              <sphereGeometry args={[0.035, 10, 8]} />
              <meshStandardMaterial color="#7d9b6a" roughness={0.85} />
            </mesh>
          ))}
        </group>
      </group>
      {/* book */}
      <mesh position={[-0.13, 0.51, 0.05]} rotation={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.16, 0.025, 0.22]} />
        <meshStandardMaterial color="#8c5a4b" roughness={0.85} />
      </mesh>
      <mesh position={[-0.13, 0.53, 0.05]} rotation={[0, 0.22, 0]} castShadow>
        <boxGeometry args={[0.15, 0.02, 0.21]} />
        <meshStandardMaterial color="#d8d3c8" roughness={0.85} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Desk({ mats }) {
  const ref = useRef()
  useRegister(ref, {
    id: 'desk',
    kind: 'inspect',
    label: 'Workspace',
    prompt: 'PRESS E TO INSPECT',
    body: 'Oak desk, 150 × 80. Laptop, notebook and the SE7ENX desk lamp (channel 1).'
  })
  const books = useMemo(
    () => [
      { c: '#31465c', h: 0.24, w: 0.05 },
      { c: '#7c4a3d', h: 0.21, w: 0.045 },
      { c: '#c9c2b4', h: 0.26, w: 0.055 },
      { c: '#3f5d4a', h: 0.22, w: 0.04 }
    ],
    []
  )
  return (
    <group ref={ref}>
      {/* top */}
      <mesh position={[3.05, 0.735, 0.55]} castShadow receiveShadow material={mats.lightWood}>
        <boxGeometry args={[0.8, 0.036, 1.5]} />
      </mesh>
      {/* metal U legs */}
      {[-0.12, 1.22].map(z => (
        <group key={z} position={[3.05, 0, z]}>
          <mesh position={[-0.32, 0.36, 0]} castShadow material={mats.metalBlack}>
            <boxGeometry args={[0.04, 0.72, 0.04]} />
          </mesh>
          <mesh position={[0.32, 0.36, 0]} castShadow material={mats.metalBlack}>
            <boxGeometry args={[0.04, 0.72, 0.04]} />
          </mesh>
          <mesh position={[0, 0.03, 0]} castShadow material={mats.metalBlack}>
            <boxGeometry args={[0.7, 0.03, 0.05]} />
          </mesh>
          <mesh position={[0, 0.7, 0]} material={mats.metalBlack}>
            <boxGeometry args={[0.7, 0.025, 0.05]} />
          </mesh>
        </group>
      ))}
      {/* laptop */}
      <group position={[3.0, 0.755, 0.72]} rotation={[0, -0.5, 0]}>
        <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.016, 0.24]} />
          <meshStandardMaterial color="#9ba1a8" roughness={0.35} metalness={0.75} />
        </mesh>
        <group position={[0, 0.015, -0.12]} rotation={[-1.9, 0, 0]}>
          <mesh position={[0, 0.11, 0]} castShadow>
            <boxGeometry args={[0.34, 0.22, 0.008]} />
            <meshStandardMaterial color="#8f959c" roughness={0.35} metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.11, 0.006]}>
            <planeGeometry args={[0.31, 0.19]} />
            <meshStandardMaterial color="#0b1524" emissive="#183a63" emissiveIntensity={0.7} roughness={0.2} />
          </mesh>
        </group>
        {/* keyboard hint */}
        <mesh position={[0, 0.017, 0.01]}>
          <planeGeometry args={[0.26, 0.14]} />
          <meshStandardMaterial color="#2b2d30" roughness={0.7} />
        </mesh>
      </group>
      {/* notebook + pen */}
      <mesh position={[2.95, 0.757, 0.1]} rotation={[0, 0.18, 0]} castShadow>
        <boxGeometry args={[0.21, 0.02, 0.28]} />
        <meshStandardMaterial color="#e8e2d5" roughness={0.9} />
      </mesh>
      <mesh position={[2.98, 0.772, 0.14]} rotation={[0, 0.4, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.005, 0.005, 0.14, 8]} />
        <meshStandardMaterial color="#22262b" roughness={0.4} />
      </mesh>
      {/* pen cup */}
      <group position={[3.25, 0.755, 0.02]}>
        <mesh position={[0, 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.035, 0.1, 14]} />
          <meshStandardMaterial color="#3a3f45" roughness={0.6} />
        </mesh>
        {[0, 1, 2].map(i => (
          <mesh key={i} position={[(i - 1) * 0.015, 0.13, 0]} rotation={[0.1 * (i - 1), 0, 0.08 * (i - 1)]} castShadow>
            <cylinderGeometry args={[0.004, 0.004, 0.13, 6]} />
            <meshStandardMaterial color={['#c9a227', '#b03a2e', '#2c3e50'][i]} roughness={0.5} />
          </mesh>
        ))}
      </group>
      {/* books on desk edge */}
      <group position={[3.2, 0.753, 1.12]} rotation={[0, -0.2, 0]}>
        {books.map((b, i) => (
          <mesh key={i} position={[0, 0.012 + i * 0.024, 0]} castShadow>
            <boxGeometry args={[b.w, 0.022, 0.17]} />
            <meshStandardMaterial color={b.c} roughness={0.85} />
          </mesh>
        ))}
      </group>
      {/* succulent */}
      <group position={[2.85, 0.753, 1.18]}>
        <mesh position={[0, 0.035, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.036, 0.07, 12]} />
          <meshStandardMaterial color="#b9a48c" roughness={0.8} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map(i => (
          <mesh key={i} position={[Math.cos(i) * 0.02, 0.09, Math.sin(i) * 0.02]} rotation={[0.5 * Math.sin(i * 2), i, 0.5 * Math.cos(i)]} castShadow>
            <sphereGeometry args={[0.022, 8, 6]} />
            <meshStandardMaterial color="#5d7f52" roughness={0.85} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Chair({ mats }) {
  return (
    <group position={[2.28, 0, 0.5]} rotation={[0, -Math.PI / 2 + 0.25, 0]}>
      {/* seat */}
      <RoundedBox args={[0.46, 0.05, 0.44]} radius={0.02} smoothness={3} position={[0, 0.45, 0]} castShadow receiveShadow material={mats.lightWood} />
      {/* backrest */}
      <RoundedBox args={[0.44, 0.42, 0.04]} radius={0.02} smoothness={3} position={[0, 0.7, -0.2]} rotation={[-0.12, 0, 0]} castShadow material={mats.lightWood} />
      {/* legs */}
      {[[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.215, z]} rotation={[z > 0 ? -0.05 : 0.05, 0, x > 0 ? -0.05 : 0.05]} castShadow material={mats.metalBlack}>
          <cylinderGeometry args={[0.016, 0.014, 0.43, 8]} />
        </mesh>
      ))}
      {/* cross braces */}
      <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.metalBlack}>
        <cylinderGeometry args={[0.008, 0.008, 0.4, 6]} />
      </mesh>
      {/* cushion */}
      <RoundedBox args={[0.42, 0.04, 0.4]} radius={0.015} smoothness={3} position={[0, 0.49, 0.01]} castShadow>
        <meshStandardMaterial color="#8a9199" roughness={0.95} />
      </RoundedBox>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Shelves({ mats }) {
  const artTx = useMemo(() => artTex(256, 1), [])
  const books = useMemo(
    () => Array.from({ length: 9 }, (_, i) => ({
      c: ['#2f3e4f', '#6d4c41', '#8d8474', '#3e5c50', '#a08b6d', '#4a4a52', '#7c5c4e', '#546e7a', '#9e9586'][i],
      h: 0.17 + (i % 4) * 0.025,
      lean: i === 6 ? 0.18 : 0
    })),
    []
  )
  return (
    <group>
      {[1.55, 1.95].map((y, si) => (
        <group key={y} position={[3.38, y, 0.45]}>
          <mesh castShadow receiveShadow material={mats.lightWood}>
            <boxGeometry args={[0.22, 0.032, 1.3]} />
          </mesh>
          {/* brackets */}
          {[-0.5, 0.5].map(z => (
            <mesh key={z} position={[0.06, -0.05, z]} material={mats.metalBlack} castShadow>
              <boxGeometry args={[0.1, 0.07, 0.015]} />
            </mesh>
          ))}
          {si === 0 ? (
            <group position={[-0.02, 0.016, -0.1]}>
              {books.map((b, i) => (
                <mesh key={i} position={[0, b.h / 2, i * 0.045 - 0.18]} rotation={[0, 0, b.lean]} castShadow>
                  <boxGeometry args={[0.13, b.h, 0.038]} />
                  <meshStandardMaterial color={b.c} roughness={0.88} />
                </mesh>
              ))}
            </group>
          ) : (
            <group>
              {/* small framed photo */}
              <group position={[0.02, 0.1, -0.3]} rotation={[0, -0.3, 0]}>
                <mesh castShadow>
                  <boxGeometry args={[0.02, 0.18, 0.14]} />
                  <meshStandardMaterial color="#26241f" roughness={0.6} />
                </mesh>
                <mesh position={[-0.012, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
                  <planeGeometry args={[0.12, 0.16]} />
                  <meshStandardMaterial map={artTx.map} roughness={0.9} />
                </mesh>
              </group>
              {/* trailing plant */}
              <group position={[0, 0.02, 0.35]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.05, 0.04, 0.08, 12]} />
                  <meshStandardMaterial color="#c7b8a5" roughness={0.8} />
                </mesh>
                {[0, 1, 2, 3, 4].map(i => (
                  <mesh key={i} position={[Math.cos(i * 2.4) * 0.04, 0.07 + (i % 2) * 0.03, Math.sin(i * 2.4) * 0.04]} rotation={[i * 0.5, i, 0.6]} castShadow>
                    <sphereGeometry args={[0.028, 8, 6]} />
                    <meshStandardMaterial color="#6a8f5c" roughness={0.85} />
                  </mesh>
                ))}
              </group>
              {/* candle */}
              <mesh position={[0, 0.04, 0.02]} castShadow>
                <cylinderGeometry args={[0.03, 0.03, 0.07, 14]} />
                <meshStandardMaterial color="#e9e3d6" roughness={0.7} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
function WindowSeat({ mats }) {
  const ref = useRef()
  useRegister(ref, {
    id: 'windowseat',
    kind: 'inspect',
    label: 'Window seat',
    prompt: 'PRESS E TO INSPECT',
    body: 'Daybed bench under the south glazing — the best seat for the city view.'
  })
  return (
    <group ref={ref}>
      {/* base */}
      <mesh position={[2.4, 0.2, 2.34]} castShadow receiveShadow material={mats.lightWood}>
        <boxGeometry args={[1.8, 0.4, 0.7]} />
      </mesh>
      {/* cushion */}
      <RoundedBox args={[1.76, 0.14, 0.66]} radius={0.05} smoothness={3} position={[2.4, 0.47, 2.34]} castShadow receiveShadow material={mats.matGrey} />
      {/* pillows */}
      <RoundedBox args={[0.42, 0.34, 0.14]} radius={0.06} smoothness={3} position={[1.85, 0.68, 2.5]} rotation={[-0.35, 0.2, 0]} castShadow material={mats.matWhite} />
      <RoundedBox args={[0.38, 0.3, 0.13]} radius={0.06} smoothness={3} position={[2.3, 0.66, 2.52]} rotation={[-0.38, -0.1, 0]} castShadow material={mats.matDark} />
      <RoundedBox args={[0.4, 0.32, 0.13]} radius={0.06} smoothness={3} position={[2.8, 0.67, 2.5]} rotation={[-0.3, 0.15, 0]} castShadow material={mats.matGrey} />
      {/* throw draped */}
      <RoundedBox args={[0.7, 0.06, 0.75]} radius={0.025} smoothness={3} position={[3.0, 0.5, 2.2]} rotation={[0, 0.2, 0.06]} castShadow material={mats.matDark} />
      {/* tray with cup */}
      <group position={[1.95, 0.56, 2.2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.02, 20]} />
          <meshStandardMaterial color="#6a5847" roughness={0.6} />
        </mesh>
        <mesh position={[0.03, 0.045, 0]} castShadow>
          <cylinderGeometry args={[0.038, 0.03, 0.07, 14]} />
          <meshStandardMaterial color="#e8e6e1" roughness={0.35} />
        </mesh>
        <mesh position={[-0.05, 0.02, 0.03]} castShadow>
          <boxGeometry args={[0.1, 0.03, 0.14]} />
          <meshStandardMaterial color="#3f4a56" roughness={0.8} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
function Plant() {
  const ref = useRef()
  useRegister(ref, {
    id: 'plant',
    kind: 'inspect',
    label: 'Monstera',
    prompt: 'PRESS E TO INSPECT',
    body: 'Monstera deliciosa, 1.4 m. Thrives on the indirect light from the south glazing.'
  })
  const leaves = useMemo(
    () =>
      Array.from({ length: 11 }, (_, i) => ({
        a: (i / 11) * Math.PI * 2 + 0.4,
        r: 0.22 + (i % 3) * 0.14,
        y: 0.55 + (i % 5) * 0.17,
        tilt: 0.5 + (i % 4) * 0.16,
        s: 0.75 + (i % 3) * 0.22
      })),
    []
  )
  return (
    <group ref={ref} position={[-3.02, 0, 2.14]}>
      {/* pot */}
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.17, 0.4, 22]} />
        <meshStandardMaterial color="#b7aa98" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.22, 22]} />
        <meshStandardMaterial color="#3b3128" roughness={1} />
      </mesh>
      {/* stems + leaves */}
      {leaves.map((l, i) => (
        <group key={i} rotation={[0, l.a, 0]}>
          <mesh position={[l.r * 0.5, 0.42 + l.y * 0.5, 0]} rotation={[0, 0, -l.tilt * 0.7]} castShadow>
            <cylinderGeometry args={[0.008, 0.012, l.y + 0.3, 6]} />
            <meshStandardMaterial color="#4e6b41" roughness={0.85} />
          </mesh>
          <mesh
            position={[Math.sin(l.tilt) * l.r + 0.1, 0.45 + l.y, Math.cos(l.tilt) * 0.04]}
            rotation={[0.35, l.a + 0.5, l.tilt * 0.8]}
            scale={[l.s, 0.12, l.s * 0.8]}
            castShadow
          >
            <sphereGeometry args={[0.24, 14, 10]} />
            <meshStandardMaterial color={i % 3 ? '#3f7a46' : '#4f8f52'} roughness={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
function FloorLamp() {
  const shade = useRef()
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
  useEffect(() => registerBulb('floor', bulbMat), [bulbMat])
  return (
    <group position={[3.15, 0, -2.2]}>
      <mesh position={[0, 0.02, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.19, 0.04, 20]} />
        <meshStandardMaterial color="#2a2b2d" roughness={0.4} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.75, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.016, 1.5, 10]} />
        <meshStandardMaterial color="#2a2b2d" roughness={0.35} metalness={0.8} />
      </mesh>
      <group position={[0, 1.62, 0]}>
        <mesh ref={shade} castShadow>
          <cylinderGeometry args={[0.16, 0.2, 0.26, 22, 1, true]} />
          <meshStandardMaterial color="#efe9dd" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <sphereGeometry args={[0.045, 12, 10]} />
          <primitive object={bulbMat} attach="material" />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
function MiscDecor({ mats }) {
  // small sculpture + carafe on nightstand handled there; here: floor cushion & book stack near rug
  return (
    <group>
      {/* stack of books on the floor by the bed */}
      <group position={[-0.15, 0, -0.35]} rotation={[0, 0.5, 0]}>
        {[
          { c: '#54453a', s: [0.2, 0.03, 0.27] },
          { c: '#7b8494', s: [0.19, 0.026, 0.26] },
          { c: '#a3907a', s: [0.18, 0.024, 0.25] }
        ].map((b, i) => (
          <mesh key={i} position={[0, 0.015 + i * 0.03, 0]} rotation={[0, i * 0.12, 0]} castShadow>
            <boxGeometry args={b.s} />
            <meshStandardMaterial color={b.c} roughness={0.88} />
          </mesh>
        ))}
      </group>
      {/* floor cushion near window seat */}
      <RoundedBox args={[0.5, 0.12, 0.5]} radius={0.05} smoothness={3} position={[1.35, 0.06, 1.6]} rotation={[0, 0.7, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#9aa3ad" roughness={0.95} />
      </RoundedBox>
    </group>
  )
}

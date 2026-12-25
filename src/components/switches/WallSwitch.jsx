// Realistic double-rocker wall switch embedded in the wall (ref image 3).
// Left rocker = Lamp 01 (Shelly channel 0), right rocker = Lamp 02 (channel 1).
//
// Flow: press -> mechanical animation + click -> POST /api/relay ->
// backend confirms from Switch.GetStatus -> authoritative state settles the
// rocker + confirm tone. On failure: revert animation + error tone + toast.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../../store/useStore'
import { setRelay } from '../../systems/shelly/client'
import { audio } from '../../systems/audio/audio'
import { registerInteractable, interactables, SWITCH_POS } from '../../layout'

const CHANNELS = [
  { id: 0, x: -0.033, name: 'Lamp 01' },
  { id: 1, x: 0.033, name: 'Lamp 02' }
]

export function WallSwitch() {
  const hw = useStore(s => s.hw)
  const pending = useStore(s => s.pending)

  const plateMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#16161a',
        roughness: 0.34,
        metalness: 0.72,
        emissive: '#000000'
      }),
    []
  )
  const goldMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#c9a86a',
        roughness: 0.32,
        metalness: 0.88,
        emissive: '#000000'
      }),
    []
  )
  const goldMat2 = goldMat.clone()
  const screwMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#8f8d88', roughness: 0.3, metalness: 0.95 }),
    []
  )

  const hovered = useStore(s => s.hovered)
  const h0 = hovered?.id === 'switch-0'
  const h1 = hovered?.id === 'switch-1'
  useEffect(() => {
    plateMat.emissive.set(h0 || h1 ? '#2a2620' : '#000000')
  }, [h0, h1, plateMat])
  useEffect(() => {
    goldMat.emissive.set(h0 ? '#3a2f18' : '#000000')
    goldMat2.emissive.set(h1 ? '#3a2f18' : '#000000')
  }, [h0, h1, goldMat, goldMat2])

  return (
    // plate faces +X into the room
    <group position={SWITCH_POS} rotation={[0, Math.PI / 2, 0]}>
      {/* back box shadow line */}
      <mesh position={[0, 0, -0.006]}>
        <boxGeometry args={[0.156, 0.156, 0.012]} />
        <meshStandardMaterial color="#0b0b0d" roughness={0.9} />
      </mesh>
      {/* face plate */}
      <RoundedBox args={[0.15, 0.15, 0.02]} radius={0.008} smoothness={4} position={[0, 0, 0.008]} castShadow material={plateMat} />
      {/* screws */}
      {[-0.058, 0.058].map(y => (
        <mesh key={y} position={[0, y, 0.019]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.004, 12]} />
          <primitive object={screwMat} attach="material" />
        </mesh>
      ))}
      {/* rockers */}
      {CHANNELS.map((c, i) => (
        <Rocker
          key={c.id}
          channel={c}
          x={c.x}
          mat={i === 0 ? goldMat : goldMat2}
          on={!!hw.relays[c.id]?.on}
          pending={!!pending[c.id]}
        />
      ))}
      {/* tiny status LEDs above rockers */}
      {CHANNELS.map((c, i) => (
        <mesh key={`led${c.id}`} position={[c.x, 0.044, 0.0185]}>
          <circleGeometry args={[0.0045, 12]} />
          <meshStandardMaterial
            color="#241c10"
            emissive="#ffb347"
            emissiveIntensity={hw.relays[c.id]?.on ? 3.2 : 0}
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* engraved labels */}
      <Label text="01" x={-0.031} />
      <Label text="02" x={0.031} />
    </group>
  )
}

function Label({ text, x }) {
  // tiny engraved channel numbers below rockers
  const tx = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'rgba(0,0,0,0)'
    ctx.clearRect(0, 0, 64, 64)
    ctx.font = 'bold 34px Inter, Arial'
    ctx.fillStyle = '#7a7468'
    ctx.textAlign = 'center'
    ctx.fillText(text, 32, 44)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [text])
  return (
    <mesh position={[x, -0.052, 0.0186]}>
      <planeGeometry args={[0.02, 0.02]} />
      <meshStandardMaterial map={tx} transparent roughness={0.6} />
    </mesh>
  )
}

function Rocker({ channel, x, mat, on, pending }) {
  const ref = useRef()
  const objRef = useRef()
  const target = useRef(on ? 0.13 : -0.13)
  const prevOn = useRef(on)

  async function toggle() {
    const store = useStore.getState()
    const id = channel.id
    if (store.pending[id]) return
    const cur = !!store.hw.relays[id]?.on
    audio.switchClick(!cur) // mechanical sound immediately
    store.setPending(id, true)
    target.current = !cur ? 0.13 : -0.13 // optimistic animation
    try {
      await setRelay(id, !cur) // resolves only with hardware confirmation
      audio.confirm()
      store.toast(`${channel.name} ${!cur ? 'ON' : 'OFF'} — confirmed by Shelly`, 'ok')
    } catch (err) {
      audio.error()
      // revert: authoritative state did not change
      target.current = cur ? 0.13 : -0.13
      store.toast(`Command failed — ${channel.name} reverted (${err.message})`, 'error')
    } finally {
      store.setPending(id, false)
    }
  }

  // interactable registration (the rocker mesh itself)
  useEffect(() => {
    const obj = objRef.current
    if (!obj) return
    obj.userData.interactId = `switch-${channel.id}`
    const entry = {
      obj,
      id: `switch-${channel.id}`,
      kind: 'switch',
      label: channel.name,
      prompt: `PRESS E — ${channel.name}`,
      onInteract: toggle
    }
    return registerInteractable(entry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // keep the prompt fresh + react to authoritative (incl. remote) changes
  useEffect(() => {
    const entry = interactables.find(e => e.id === `switch-${channel.id}`)
    if (entry) entry.prompt = `PRESS E — ${channel.name} ${on ? 'OFF' : 'ON'}`
    if (prevOn.current !== on && !pending) {
      audio.relayClunk()
      useStore.getState().toast(`${channel.name} changed on hardware — scene synced`, 'info')
    }
    prevOn.current = on
  }, [on, pending, channel.name])

  useEffect(() => {
    if (!pending) target.current = on ? 0.13 : -0.13
  }, [on, pending])

  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.x = THREE.MathUtils.damp(ref.current.rotation.x, target.current, 14, dt)
  })

  return (
    <group position={[x, 0, 0.017]}>
      <group ref={ref} rotation={[-0.13, 0, 0]}>
        <group ref={objRef}>
          <RoundedBox args={[0.056, 0.066, 0.014]} radius={0.005} smoothness={3} position={[0, 0, 0.004]} castShadow material={mat} />
          {/* subtle ridge on the rocker face */}
          <mesh position={[0, 0, 0.012]}>
            <boxGeometry args={[0.048, 0.0025, 0.0025]} />
            <primitive object={mat} attach="material" />
          </mesh>
          {/* generous invisible hitbox — makes aiming/tapping forgiving */}
          <mesh position={[0, 0, 0.006]}>
            <boxGeometry args={[0.074, 0.084, 0.03]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

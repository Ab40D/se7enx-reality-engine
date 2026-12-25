// The 3D canvas — composes room, furniture, switches, lighting, exterior,
// camera rigs and post-processing. Quality presets scale effects/shadows.
import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, SMAA, DepthOfField } from '@react-three/postprocessing'
import * as THREE from 'three'
import { useStore } from '../store/useStore'
import { Room } from './room/Room'
import { Furniture } from './furniture/Furniture'
import { WallSwitch } from './switches/WallSwitch'
import { Lighting } from './lighting/RoomLights'
import { Exterior } from './environment/Exterior'
import { Controls } from './camera/Controls'
import { IntroCam } from './camera/Intro'
import { SPAWN } from '../layout'

function Exposure() {
  const { gl } = useThree()
  const phase = useStore(s => s.phase)
  const last = useRef(0)
  useFrame(() => {
    if (typeof window !== 'undefined') window.__RAF__ = (window.__RAF__ || 0) + 1
    // after the intro, keep a stable filmic exposure (intro cam owns it before)
    if (phase === 'free' && !last.current) {
      last.current = 1
      gl.toneMappingExposure = 0.9
    }
    if (phase !== 'free') last.current = 0
  })
  return null
}

function Rig() {
  const phase = useStore(s => s.phase)
  const setPhase = useStore(s => s.setPhase)
  if (phase === 'intro') return <IntroCam onDone={() => setPhase('free')} />
  return <Controls enabled={phase === 'free'} />
}

function Post() {
  const quality = useStore(s => s.quality)
  const phase = useStore(s => s.phase)
  if (quality !== 'high') return null
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <SMAA />
      {phase === 'intro' && (
        <DepthOfField focusDistance={0.018} focalLength={0.06} bokehScale={2.4} />
      )}
      <Bloom mipmapBlur intensity={0.4} luminanceThreshold={0.9} luminanceSmoothing={0.12} radius={0.7} />
      <Vignette eskil={false} offset={0.24} darkness={0.62} />
    </EffectComposer>
  )
}

function World() {
  const quality = useStore(s => s.quality)
  return (
    <>
      <Lighting />
      <Room />
      <Furniture />
      <WallSwitch />
      <Exterior quality={quality} />
      {/* static local reflections for metals/glass — no network assets */}
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.6} position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 14, 1]} color="#dfe8f4" />
        <Lightformer intensity={2.4} position={[0, 2.4, 9]} scale={[12, 5, 1]} color="#ffffff" form="rect" />
        <Lightformer intensity={1.1} position={[-9, 2, 0]} rotation={[0, Math.PI / 2, 0]} scale={[10, 5, 1]} color="#f2e8d8" />
        <Lightformer intensity={0.5} position={[0, -3, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[14, 14, 1]} color="#6a655c" />
      </Environment>
    </>
  )
}

export function Scene() {
  const quality = useStore(s => s.quality)
  const isMobile = useStore(s => s.isMobile)
  const dpr = quality === 'high' ? [1, 1.75] : [1, 1.25]

  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={dpr}
      gl={{
        antialias: quality === 'high',
        powerPreference: 'high-performance',
        alpha: false,
        stencil: false,
        preserveDrawingBuffer: true // enables in-app screenshots / canvas capture
      }}
      camera={{ fov: 58, near: 0.06, far: 620, position: [18, 2.2, 46] }}
      onCreated={({ gl, scene, camera }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 0.02
        gl.shadowMap.type = THREE.PCFSoftShadowMap
        scene.background = new THREE.Color('#0a0d13')
        if (typeof window !== 'undefined') {
          window.__CAM__ = camera
          window.__GL__ = gl
          window.__SCENE__ = scene
        }
      }}
      frameloop="always"
    >
      <Suspense fallback={null}>
        <World />
      </Suspense>
      <Rig />
      <Exposure />
      <Post />
      {isMobile && quality === 'high' && null}
    </Canvas>
  )
}

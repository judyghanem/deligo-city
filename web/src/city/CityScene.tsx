import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette, Noise } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { buildLayout, type CityLayout } from './layout'
import { Building, FillerBuilding } from './Building'
import { Street } from './Street'
import { Lights, Sky, Skyline } from './Atmosphere'
import { Pedestrians, Traffic } from './Life'
import { Player } from './Player'
import { attachKeyboard, attachLook } from './input'
import { useCity, type Quality } from '../store/city'
import type { CityBusiness, Zone } from '../lib/types'

function Beacon({ layout }: { layout: CityLayout }) {
  const targetId = useCity((s) => s.targetId)
  const ref = useRef<THREE.Group>(null)
  const plot = layout.plots.find((p) => p.business?.business_id === targetId)
  useFrame(({ clock }) => {
    if (!ref.current) return
    ref.current.children[1].position.y = 6 + Math.sin(clock.elapsedTime * 2.4) * 0.35
    ref.current.children[1].rotation.y = clock.elapsedTime * 1.5
  })
  if (!plot) return null
  return (
    <group ref={ref} position={[plot.entrance.x, 0, plot.entrance.z]}>
      <mesh position={[0, 30, 0]}>
        <cylinderGeometry args={[0.35, 0.9, 60, 16, 1, true]} />
        <meshBasicMaterial color={new THREE.Color('#3fe0f0').multiplyScalar(1.6)} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.45, 0.9, 4]} />
        <meshBasicMaterial color={new THREE.Color('#3fe0f0').multiplyScalar(3)} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Plots({ layout, quality }: { layout: CityLayout; quality: Quality }) {
  const nearbyId = useCity((s) => s.nearbyId)
  return (
    <>
      {layout.plots.map((p) => p.business
        ? <Building key={p.key} plot={p} quality={quality} highlighted={nearbyId === p.business.business_id} />
        : <FillerBuilding key={p.key} plot={p} quality={quality} />)}
    </>
  )
}

function Effects({ quality }: { quality: Quality }) {
  return (
    <EffectComposer multisampling={quality === 'high' ? 4 : 0} enableNormalPass={false}>
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={quality === 'low' ? 0.7 : 0.95} radius={0.72} levels={quality === 'low' ? 5 : 7} />
      <Noise opacity={0.035} premultiply />
      <Vignette offset={0.28} darkness={0.72} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  )
}

export interface CitySceneProps {
  businesses: CityBusiness[]
  zones: Zone[]
  activeZoneId: number | null
  entering: number | null
  onEnter: (id: number) => void
  paused: boolean
  frozen: boolean
  onReady?: () => void
  cinematic?: boolean
}

function CinematicCamera({ layout }: { layout: CityLayout }) {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime * 0.035
    const span = layout.maxX - 20
    const x = 10 + ((Math.sin(t) + 1) / 2) * span
    camera.position.set(x, 9 + Math.sin(t * 2.3) * 1.5, -2 + Math.sin(t * 1.3) * 3)
    camera.lookAt(x + 22, 4, Math.sin(t * 0.7) * 4)
  })
  return null
}

export default function CityScene(props: CitySceneProps) {
  const { businesses, zones } = props
  const quality = useCity((s) => s.quality)
  const setQuality = useCity((s) => s.setQuality)
  const layout = useMemo(() => buildLayout(businesses, zones), [businesses, zones])
  const wrap = useRef<HTMLDivElement>(null)
  const [dprCap, setDprCap] = useState(quality === 'high' ? 1.75 : quality === 'medium' ? 1.35 : 1)

  useEffect(() => { setDprCap(quality === 'high' ? 1.75 : quality === 'medium' ? 1.35 : 1) }, [quality])
  useEffect(() => attachKeyboard(), [])
  useEffect(() => (wrap.current && !props.cinematic ? attachLook(wrap.current) : undefined), [props.cinematic])

  return (
    <div ref={wrap} className="absolute inset-0 touch-none select-none" style={{ cursor: props.cinematic ? 'default' : 'grab' }}>
      <Canvas
        frameloop={props.paused ? 'never' : 'always'}
        dpr={[1, dprCap]}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false }}
        camera={{ fov: 55, near: 0.1, far: 600, position: [0, 6, 0] }}
        onCreated={({ gl, scene }) => {
          gl.toneMapping = THREE.NoToneMapping
          gl.outputColorSpace = THREE.SRGBColorSpace
          scene.fog = new THREE.FogExp2('#0b1024', quality === 'low' ? 0.012 : 0.0085)
          scene.background = new THREE.Color('#05080f')
          props.onReady?.()
        }}
      >
        <PerformanceMonitor
          onDecline={() => setDprCap((d) => Math.max(0.75, d - 0.25))}
          onFallback={() => { if (quality !== 'low') setQuality(quality === 'high' ? 'medium' : 'low') }}
          flipflops={3}
        />
        <AdaptiveDpr pixelated={false} />
        <Suspense fallback={null}>
          <Sky />
          <Lights quality={quality} />
          <Street layout={layout} quality={quality} activeZoneId={props.activeZoneId} />
          <Plots layout={layout} quality={quality} />
          <Skyline layout={layout} quality={quality} />
          <Traffic layout={layout} quality={quality} />
          <Pedestrians layout={layout} quality={quality} />
          {props.cinematic ? <CinematicCamera layout={layout} /> : (
            <>
              <Player layout={layout} entering={props.entering} onEnter={props.onEnter} frozen={props.frozen} />
              <Beacon layout={layout} />
            </>
          )}
          <Effects quality={quality} />
        </Suspense>
      </Canvas>
    </div>
  )
}

export { buildLayout }

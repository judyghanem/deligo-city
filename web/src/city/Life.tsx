// Street life: cars that stop for the walker, and pedestrians strolling the sidewalks.
import { useMemo, createRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { CityLayout } from './layout'
import { ROAD_HALF, WALK_EDGE } from './layout'
import { Character, PEDESTRIAN_OUTFITS, type CharacterHandle } from './Character'
import { live, type Quality } from '../store/city'
import { glowTexture } from './textures'
import { rand } from '../lib/brand'

const CAR_COLORS = ['#1f2c4a', '#6a1f2b', '#d9d4c7', '#2b2b30', '#1e4a46', '#3a2a5c', '#8a6a2a']

function CarBody({ color }: { color: string }) {
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.28, envMapIntensity: 1.4 }), [color])
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0a0e16', metalness: 0.9, roughness: 0.08 }), [])
  const tyre = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0b0b0e', roughness: 0.8 }), [])
  const head = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4dc').multiplyScalar(4), toneMapped: false }), [])
  const tail = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2d3a').multiplyScalar(3), toneMapped: false }), [])
  return (
    <group>
      <mesh material={paint} position={[0, 0.62, 0]}><boxGeometry args={[4.3, 0.62, 1.86]} /></mesh>
      <mesh material={paint} position={[-0.25, 1.12, 0]}><boxGeometry args={[2.3, 0.5, 1.66]} /></mesh>
      <mesh material={glass} position={[-0.25, 1.13, 0]}><boxGeometry args={[2.34, 0.4, 1.68]} /></mesh>
      {[[-1.4, 0.95], [1.4, 0.95], [-1.4, -0.95], [1.4, -0.95]].map(([x, z], i) => (
        <mesh key={i} material={tyre} position={[x, 0.36, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.36, 0.36, 0.26, 16]} /></mesh>
      ))}
      {[0.62, -0.62].map((z) => <mesh key={`h${z}`} material={head} position={[2.16, 0.7, z]}><boxGeometry args={[0.04, 0.14, 0.38]} /></mesh>)}
      {[0.66, -0.66].map((z) => <mesh key={`t${z}`} material={tail} position={[-2.16, 0.72, z]}><boxGeometry args={[0.04, 0.12, 0.42]} /></mesh>)}
      {/* headlight beam on the road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[5.2, 0.03, 0]} renderOrder={2}>
        <planeGeometry args={[6.5, 3.4]} />
        <meshBasicMaterial map={glowTexture()} color={new THREE.Color('#fff0d0').multiplyScalar(0.55)} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export function Traffic({ layout, quality }: { layout: CityLayout; quality: Quality }) {
  const count = quality === 'low' ? 3 : quality === 'medium' ? 5 : 8
  const cars = useMemo(() => {
    const r = rand(77)
    return Array.from({ length: count }, (_, i) => {
      const dir = i % 2 === 0 ? 1 : -1
      return { dir, x: r() * layout.maxX, speed: 7 + r() * 5, v: 0, color: CAR_COLORS[i % CAR_COLORS.length], ref: createRef<THREE.Group>() }
    })
  }, [count, layout.maxX])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const span = layout.maxX + 80
    for (const c of cars) {
      const laneZ = c.dir === 1 ? 3.4 : -3.4 // right-hand traffic
      // stop for the walker if they are on this lane, ahead of the car
      const ahead = (live.player.x - c.x) * c.dir
      const onLane = Math.abs(live.player.z - laneZ) < 2.4
      let target = c.speed
      if (onLane && ahead > 0 && ahead < 14) target = ahead < 6 ? 0 : c.speed * (ahead - 6) / 8
      // keep distance from the car in front
      for (const o of cars) {
        if (o === c || o.dir !== c.dir) continue
        const gap = (o.x - c.x) * c.dir
        if (gap > 0 && gap < 10) target = Math.min(target, o.v * 0.9)
      }
      c.v += (target - c.v) * Math.min(1, dt * 2.2)
      c.x += c.v * c.dir * dt
      if (c.x > layout.maxX + 40) c.x -= span
      if (c.x < -40) c.x += span
      const g = c.ref.current
      if (g) { g.position.set(c.x, 0, laneZ); g.rotation.y = c.dir === 1 ? 0 : Math.PI }
    }
  })

  return <>{cars.map((c, i) => <group key={i} ref={c.ref}><CarBody color={c.color} /></group>)}</>
}

export function Pedestrians({ layout, quality }: { layout: CityLayout; quality: Quality }) {
  const count = quality === 'low' ? 4 : quality === 'medium' ? 8 : 14
  const peds = useMemo(() => {
    const r = rand(5)
    return Array.from({ length: count }, (_, i) => {
      const side = i % 2 ? 1 : -1
      const z = side * (ROAD_HALF + 2.4 + r() * 1.6)
      const x = 8 + r() * (layout.maxX - 16)
      return {
        x, z, laneZ: z, dir: r() > 0.5 ? 1 : -1, speed: 1.1 + r() * 0.6, pause: 0, v: 0,
        outfit: PEDESTRIAN_OUTFITS[i % PEDESTRIAN_OUTFITS.length], scale: 0.92 + r() * 0.14,
        ref: createRef<THREE.Group>(), rig: createRef<CharacterHandle>(), seed: r(),
      }
    })
  }, [count, layout.maxX])

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const t = clock.elapsedTime
    for (const p of peds) {
      const dx = live.player.x - p.x; const dz = live.player.z - p.z
      const near = dx * dx + dz * dz < 2.2 * 2.2
      if (p.pause > 0) p.pause -= dt
      else if (Math.sin(t * 0.13 + p.seed * 40) > 0.985) p.pause = 2 + p.seed * 3 // stop to look at a window
      const want = near || p.pause > 0 ? 0 : p.speed
      p.v += (want - p.v) * Math.min(1, dt * 4)
      p.x += p.v * p.dir * dt
      // step aside around the player, then drift back to the walking line
      const targetZ = near ? p.laneZ + Math.sign(p.z - live.player.z || 1) * 0.9 : p.laneZ
      p.z += (targetZ - p.z) * Math.min(1, dt * 2)
      p.z = Math.max(-(WALK_EDGE - 0.6), Math.min(WALK_EDGE - 0.6, p.z))
      if (p.x > layout.maxX - 6) p.dir = -1
      if (p.x < 6) p.dir = 1
      const g = p.ref.current
      if (g) { g.position.set(p.x, 0.12, p.z); g.rotation.y = p.dir === 1 ? Math.PI / 2 : -Math.PI / 2 }
      p.rig.current?.animate(dt, p.v, t)
    }
  })

  return <>{peds.map((p, i) => <group key={i} ref={p.ref}><Character ref={p.rig} outfit={p.outfit} scale={p.scale} /></group>)}</>
}

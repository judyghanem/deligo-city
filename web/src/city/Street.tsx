import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import type { CityLayout } from './layout'
import { CROSS_LEN, ROAD_HALF, WALK_EDGE } from './layout'
import { asphaltTextures, glowTexture, labelTexture, pavingTexture } from './textures'
import type { Quality } from '../store/city'

const glow = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k)

export function Street({ layout, quality, activeZoneId }: { layout: CityLayout; quality: Quality; activeZoneId: number | null }) {
  const len = layout.maxX - layout.minX
  const midX = (layout.maxX + layout.minX) / 2
  const { color: asphalt, rough } = useMemo(() => {
    const t = asphaltTextures()
    const c = t.color.clone(); c.repeat.set(len / 14, 2.2); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true
    const r = t.rough.clone(); r.repeat.set(len / 22, 1.4); r.wrapS = r.wrapT = THREE.RepeatWrapping; r.needsUpdate = true
    return { color: c, rough: r }
  }, [len])
  const paving = useMemo(() => {
    const t = pavingTexture().clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len / 4, 5 / 4); t.needsUpdate = true; return t
  }, [len])

  return (
    <group>
      {/* road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[midX, 0, 0]} receiveShadow>
        <planeGeometry args={[len + 200, ROAD_HALF * 2]} />
        {quality === 'high' ? (
          <MeshReflectorMaterial
            map={asphalt} roughnessMap={rough} roughness={0.55} metalness={0.35}
            blur={[260, 90]} resolution={512} mixBlur={1.2} mixStrength={3.2} mixContrast={1.1}
            depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#9aa3b8" mirror={0.6}
          />
        ) : (
          <meshStandardMaterial map={asphalt} roughnessMap={rough} roughness={quality === 'medium' ? 0.45 : 0.8} metalness={0.25} color="#9aa3b8" envMapIntensity={quality === 'medium' ? 1.2 : 0.3} />
        )}
      </mesh>

      {/* sidewalks + curbs on both sides */}
      {[1, -1].map((s) => (
        <group key={s}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[midX, 0.12, s * (ROAD_HALF + (WALK_EDGE - ROAD_HALF) / 2)]}>
            <planeGeometry args={[len, WALK_EDGE - ROAD_HALF]} />
            <meshStandardMaterial map={paving} roughness={0.7} metalness={0.1} envMapIntensity={0.6} />
          </mesh>
          <mesh position={[midX, 0.06, s * ROAD_HALF]}>
            <boxGeometry args={[len, 0.13, 0.25]} />
            <meshStandardMaterial color="#5b6275" roughness={0.6} />
          </mesh>
          {/* beyond the building line: ground under the buildings and alleys */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[midX, 0.1, s * (WALK_EDGE + 40)]}>
            <planeGeometry args={[len + 200, 80]} />
            <meshStandardMaterial color="#0d111b" roughness={1} />
          </mesh>
        </group>
      ))}

      <LaneMarkings layout={layout} />
      {layout.crossings.map((x) => <Crossing key={x} x={x} quality={quality} />)}
      <WelcomeSquare />
      <EndPlaza x={layout.maxX} />
      {layout.districts.map((d) => (
        <DistrictGate key={d.zone.zone_id} x={d.gateX} name={d.zone.zone_name}
          sub={activeZoneId == null ? `Delivery ${d.zone.delivery_fee} EGP` : d.zone.zone_id === activeZoneId ? 'Delivers to you' : 'Outside your delivery zone'}
          active={activeZoneId == null || d.zone.zone_id === activeZoneId} />
      ))}
      <StreetFurniture layout={layout} quality={quality} />
    </group>
  )
}

function LaneMarkings({ layout }: { layout: CityLayout }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const dashes = useMemo(() => {
    const out: number[] = []
    for (let x = 2; x < layout.maxX - 2; x += 5) {
      if (layout.crossings.some((c) => Math.abs(x - c) < CROSS_LEN / 2 + 1)) continue
      out.push(x)
    }
    return out
  }, [layout])
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return
    const o = new THREE.Object3D()
    dashes.forEach((x, i) => { o.position.set(x, 0.015, 0); o.rotation.set(-Math.PI / 2, 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
    m.instanceMatrix.needsUpdate = true
  }, [dashes])
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, dashes.length]}>
        <planeGeometry args={[2.4, 0.16]} />
        <meshStandardMaterial color="#d9d2b8" emissive="#d9d2b8" emissiveIntensity={0.08} roughness={0.5} />
      </instancedMesh>
      {[1, -1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[(layout.maxX) / 2, 0.014, s * (ROAD_HALF - 0.45)]}>
          <planeGeometry args={[layout.maxX, 0.1]} />
          <meshStandardMaterial color="#c9b98a" roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function Crossing({ x, quality }: { x: number; quality: Quality }) {
  const stripes = useMemo(() => Array.from({ length: 9 }, (_, i) => -ROAD_HALF + 0.9 + i * 1.55), [])
  return (
    <group position={[x, 0, 0]}>
      {/* the cross street disappears into the fog */}
      {[1, -1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, s * (WALK_EDGE + 40)]}>
          <planeGeometry args={[CROSS_LEN - 4, 80]} />
          <meshStandardMaterial color="#171a22" roughness={quality === 'low' ? 0.9 : 0.5} metalness={0.2} />
        </mesh>
      ))}
      {[-CROSS_LEN / 2 + 2.2, CROSS_LEN / 2 - 2.2].map((cx) => stripes.map((z) => (
        <mesh key={`${cx}${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.016, z]}>
          <planeGeometry args={[2.6, 0.7]} />
          <meshStandardMaterial color="#e6e0cc" roughness={0.5} />
        </mesh>
      )))}
      {/* traffic light poles */}
      {[[1, 1], [-1, -1]].map(([sx, sz]) => (
        <group key={sx} position={[sx * (CROSS_LEN / 2 - 1), 0, sz * (ROAD_HALF + 0.6)]}>
          <mesh position={[0, 2.4, 0]}><cylinderGeometry args={[0.08, 0.1, 4.8, 8]} /><meshStandardMaterial color="#1d222c" metalness={0.6} roughness={0.4} /></mesh>
          <mesh position={[0, 4.3, -sz * 1.4]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.06, 0.06, 2.8, 6]} /><meshStandardMaterial color="#1d222c" /></mesh>
          <TrafficHead position={[0, 4.1, -sz * 2.6]} />
        </group>
      ))}
    </group>
  )
}

function TrafficHead({ position }: { position: [number, number, number] }) {
  const red = useRef<THREE.MeshBasicMaterial>(null)
  const green = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }) => {
    const on = Math.floor(clock.elapsedTime / 6) % 2 === 0
    red.current?.color.copy(glow('#ff3b3b', on ? 3.5 : 0.15))
    green.current?.color.copy(glow('#3bff9a', on ? 0.15 : 3.5))
  })
  return (
    <group position={position}>
      <mesh><boxGeometry args={[0.4, 1, 0.35]} /><meshStandardMaterial color="#14171e" /></mesh>
      <mesh position={[0, 0.25, 0.18]}><circleGeometry args={[0.12, 16]} /><meshBasicMaterial ref={red} toneMapped={false} /></mesh>
      <mesh position={[0, -0.25, 0.18]}><circleGeometry args={[0.12, 16]} /><meshBasicMaterial ref={green} toneMapped={false} /></mesh>
      <mesh position={[0, 0.25, -0.18]} rotation={[0, Math.PI, 0]}><circleGeometry args={[0.12, 16]} /><meshBasicMaterial color={glow('#ff3b3b', 1.2)} toneMapped={false} /></mesh>
    </group>
  )
}

function DistrictGate({ x, name, sub, active }: { x: number; name: string; sub: string; active: boolean }) {
  const color = active ? '#3fe0f0' : '#8b7cf6'
  const tex = useMemo(() => labelTexture(name, color, sub), [name, color, sub])
  const bar = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }) => { bar.current?.color.copy(glow(color, (active ? 2.6 : 1.2) + Math.sin(clock.elapsedTime * 1.4) * 0.25)) })
  const span = (WALK_EDGE + 0.3) * 2
  return (
    <group position={[x, 0, 0]}>
      {[1, -1].map((s) => (
        <group key={s} position={[0, 0, s * (WALK_EDGE + 0.3)]}>
          <mesh position={[0, 3.6, 0]}><boxGeometry args={[0.6, 7.2, 0.6]} /><meshStandardMaterial color="#1b2133" metalness={0.6} roughness={0.35} /></mesh>
          <mesh position={[0.31, 3.6, 0]}><boxGeometry args={[0.04, 6.6, 0.3]} /><meshBasicMaterial color={glow(color, active ? 2 : 0.8)} toneMapped={false} /></mesh>
        </group>
      ))}
      <mesh position={[0, 7.5, 0]}><boxGeometry args={[0.7, 0.7, span]} /><meshStandardMaterial color="#1b2133" metalness={0.6} roughness={0.35} /></mesh>
      <mesh position={[0, 7.12, 0]}><boxGeometry args={[0.74, 0.05, span - 1]} /><meshBasicMaterial ref={bar} toneMapped={false} /></mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.38, 7.55, 0]} rotation={[0, s * Math.PI / 2, 0]}>
          <planeGeometry args={[11, 2.06]} />
          <meshBasicMaterial map={tex} transparent toneMapped={false} color={glow('#ffffff', active ? 1.6 : 0.9)} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

function WelcomeSquare() {
  const ring = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => { if (ring.current) ring.current.rotation.y = clock.elapsedTime * 0.25 })
  return (
    <group position={[17, 0, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[6.5, 64]} />
        <meshStandardMaterial color="#232838" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[6.2, 6.4, 64]} /><meshBasicMaterial color={glow('#3fe0f0', 1.6)} toneMapped={false} />
      </mesh>
      {/* monument: a stack of rings around a light column */}
      <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[2.9, 3.1, 1, 32]} /><meshStandardMaterial color="#1a1f2c" metalness={0.5} roughness={0.4} /></mesh>
      <mesh position={[0, 3.5, 0]}><cylinderGeometry args={[0.18, 0.18, 6, 12]} /><meshBasicMaterial color={glow('#ffb54a', 3)} toneMapped={false} /></mesh>
      <group ref={ring}>
        <mesh position={[0, 4.2, 0]} rotation={[Math.PI / 2.4, 0, 0]}><torusGeometry args={[1.8, 0.05, 8, 64]} /><meshBasicMaterial color={glow('#3fe0f0', 2.5)} toneMapped={false} /></mesh>
        <mesh position={[0, 4.2, 0]} rotation={[Math.PI / 2, Math.PI / 3, 0]}><torusGeometry args={[1.5, 0.05, 8, 64]} /><meshBasicMaterial color={glow('#8b7cf6', 2.5)} toneMapped={false} /></mesh>
      </group>
      <mesh position={[0, 6.8, 0]}><sphereGeometry args={[0.45, 24, 16]} /><meshBasicMaterial color={glow('#ffb54a', 3.5)} toneMapped={false} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <planeGeometry args={[18, 18]} />
        <meshBasicMaterial map={glowTexture()} color={glow('#ffb54a', 0.35)} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

function EndPlaza({ x }: { x: number }) {
  const tex = useMemo(() => labelTexture('DeliGo', '#3fe0f0', 'Night District'), [])
  return (
    <group position={[x + 4, 0, 0]}>
      <mesh position={[0, 9, 0]}><boxGeometry args={[6, 18, 30]} /><meshStandardMaterial color="#151a28" roughness={0.6} metalness={0.4} /></mesh>
      <mesh position={[-3.02, 12, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[20, 3.75]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} color={glow('#ffffff', 1.8)} depthWrite={false} />
      </mesh>
      {[-12, -6, 0, 6, 12].map((z) => (
        <mesh key={z} position={[-3.05, 5, z]}><boxGeometry args={[0.05, 7, 0.05]} /><meshBasicMaterial color={glow('#8b7cf6', 2)} toneMapped={false} /></mesh>
      ))}
    </group>
  )
}

// ---------- instanced lamps, trees, benches, bollards + lamp light pools ----------
function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: { x: number; y?: number; z: number; rot?: number; s?: number }[]) {
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return
    const o = new THREE.Object3D()
    items.forEach((it, i) => {
      o.position.set(it.x, it.y ?? 0, it.z); o.rotation.set(0, it.rot ?? 0, 0); o.scale.setScalar(it.s ?? 1)
      o.updateMatrix(); m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [ref, items])
}

function StreetFurniture({ layout, quality }: { layout: CityLayout; quality: Quality }) {
  const poles = useRef<THREE.InstancedMesh>(null)
  const arms = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const pools = useRef<THREE.InstancedMesh>(null)
  const trunks = useRef<THREE.InstancedMesh>(null)
  const crowns = useRef<THREE.InstancedMesh>(null)
  const planters = useRef<THREE.InstancedMesh>(null)
  const seats = useRef<THREE.InstancedMesh>(null)
  const bolls = useRef<THREE.InstancedMesh>(null)

  const lampItems = useMemo(() => layout.lamps.map((l) => ({ ...l, y: 2.9, rot: l.z > 0 ? 0 : Math.PI })), [layout])
  const headItems = useMemo(() => layout.lamps.map((l) => ({ x: l.x, y: 5.55, z: l.z - Math.sign(l.z) * 1.25 })), [layout])
  const armItems = useMemo(() => layout.lamps.map((l) => ({ x: l.x, y: 5.75, z: l.z - Math.sign(l.z) * 0.65 })), [layout])
  const poolItems = useMemo(() => layout.lamps.map((l) => ({ x: l.x, y: 0.035, z: l.z - Math.sign(l.z) * 1.6 })), [layout])
  const treeItems = useMemo(() => layout.trees.map((t) => ({ x: t.x, y: 1.3, z: t.z, s: t.s, rot: t.x })), [layout])
  const planterItems = useMemo(() => layout.trees.map((t) => ({ x: t.x, y: 0.25, z: t.z })), [layout])
  const crownItems = useMemo(() => layout.trees.map((t) => ({ x: t.x, y: 3.3 * t.s, z: t.z, s: t.s, rot: t.x * 1.7 })), [layout])
  const benchItems = useMemo(() => layout.benches.map((b) => ({ ...b, y: 0.45 })), [layout])
  const bollardItems = useMemo(() => layout.bollards.map((b) => ({ ...b, y: 0.47 })), [layout])

  useInstances(poles, lampItems)
  useInstances(arms, armItems)
  useInstances(heads, headItems)
  useInstances(pools, poolItems)
  useInstances(trunks, treeItems)
  useInstances(crowns, crownItems)
  useInstances(planters, planterItems)
  useInstances(seats, benchItems)
  useInstances(bolls, bollardItems)

  const armGeo = useMemo(() => new THREE.BoxGeometry(0.08, 0.08, 1.4), [])
  const poolGeo = useMemo(() => { const g = new THREE.PlaneGeometry(7, 7); g.rotateX(-Math.PI / 2); return g }, [])
  const crownGeo = useMemo(() => new THREE.IcosahedronGeometry(1.5, quality === 'high' ? 1 : 0), [quality])

  return (
    <group>
      <instancedMesh ref={poles} args={[undefined, undefined, lampItems.length]}>
        <cylinderGeometry args={[0.07, 0.11, 5.8, 8]} /><meshStandardMaterial color="#1c212c" metalness={0.7} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[armGeo, undefined, armItems.length]}><meshStandardMaterial color="#1c212c" metalness={0.7} roughness={0.35} /></instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, headItems.length]}>
        <boxGeometry args={[0.5, 0.12, 0.28]} /><meshBasicMaterial color={glow('#ffd59a', 4)} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={pools} args={[poolGeo, undefined, poolItems.length]} renderOrder={2}>
        <meshBasicMaterial map={glowTexture()} color={glow('#ffc47a', 0.5)} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, treeItems.length]}>
        <cylinderGeometry args={[0.1, 0.16, 2.6, 6]} /><meshStandardMaterial color="#2b211b" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[crownGeo, undefined, crownItems.length]}>
        <meshStandardMaterial color="#1e3b30" emissive="#0f2a2a" emissiveIntensity={0.5} roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={planters} args={[undefined, undefined, planterItems.length]}>
        <boxGeometry args={[1.5, 0.5, 1.5]} /><meshStandardMaterial color="#323849" roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={seats} args={[undefined, undefined, benchItems.length]}>
        <boxGeometry args={[1.9, 0.5, 0.6]} /><meshStandardMaterial color="#5a4632" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={bolls} args={[undefined, undefined, bollardItems.length]}>
        <cylinderGeometry args={[0.13, 0.15, 0.95, 10]} /><meshStandardMaterial color="#2a3040" emissive="#3fe0f0" emissiveIntensity={0.35} metalness={0.5} roughness={0.4} />
      </instancedMesh>
    </group>
  )
}

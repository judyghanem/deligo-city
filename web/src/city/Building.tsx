// One business building. Local frame: width along X, front face at z = 0 facing +Z,
// the building extends back to z = -depth. The parent rotates it to face the street.
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { Plot } from './layout'
import { PLOT_D } from './layout'
import { facadeTextures, glowTexture, latticeTexture, logoTexture, shutterTexture, signTexture, stripeTexture } from './textures'
import { rand, type Identity } from '../lib/brand'
import { useCity, type Quality } from '../store/city'

const GROUND_H = 4.4
const FLOOR_H = 3.3

function neonMat(color: string, intensity: number) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false })
  return m
}

export function Building({ plot, quality, highlighted }: { plot: Plot; quality: Quality; highlighted: boolean }) {
  const b = plot.business!
  const id = plot.identity!
  const w = plot.width
  const D = PLOT_D
  const H = GROUND_H + plot.floors * FLOOR_H
  const status: 'open' | 'closed' | 'pending' | 'suspended' =
    b.status === 'Pending' ? 'pending' : b.status === 'Suspended' ? 'suspended' : b.is_open_now ? 'open' : 'closed'
  const lit = status === 'open'
  const rot = plot.side === 1 ? Math.PI : 0
  const detail = quality !== 'low'

  const mats = useMemo(() => {
    const style = id.archetype === 'pharmacy' ? 'band' : id.archetype === 'izakaya' || id.archetype === 'bistro' ? 'tall' : 'grid'
    const tex = facadeTextures(plot.seed, plot.floors, id.facade, id.glass, style)
    const dimWindows = status === 'pending' ? 0.08 : 1
    const facade = new THREE.MeshStandardMaterial({ map: tex.color, emissiveMap: tex.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.15 * dimWindows, roughness: 0.82, metalness: 0.05 })
    const wall = new THREE.MeshStandardMaterial({ color: id.facade2, roughness: 0.85 })
    const roof = new THREE.MeshStandardMaterial({ color: '#141824', roughness: 0.95 })
    const trim = new THREE.MeshStandardMaterial({ color: id.trim, roughness: 0.45, metalness: id.archetype === 'bistro' ? 0.8 : 0.2 })
    const glass = new THREE.MeshStandardMaterial({
      color: '#0b0f18', emissive: new THREE.Color(id.glass), emissiveIntensity: lit ? 1.25 : status === 'closed' ? 0.18 : 0.05,
      roughness: 0.08, metalness: 0.6,
    })
    const sign = new THREE.MeshBasicMaterial({
      map: signTexture(b.business_name, id, {
        dim: !lit && status !== 'closed',
        sub: status === 'pending' ? 'Opening soon' : status === 'suspended' ? 'Temporarily closed' : status === 'closed' ? 'Closed now' : (b.cuisine_type || b.pharmacy_type || '') + '',
      }),
      transparent: true, toneMapped: false, depthWrite: false,
    })
    const logo = new THREE.MeshBasicMaterial({ map: logoTexture(id), toneMapped: false })
    const neon = neonMat(id.neon, lit ? 3.2 : status === 'closed' ? 0.6 : 0.25)
    const accent = neonMat(id.accent, lit ? 2.4 : 0.3)
    return { facade, wall, roof, trim, glass, sign, logo, neon, accent }
  }, [plot.seed, plot.floors, id, b.business_name, b.cuisine_type, b.pharmacy_type, status, lit])

  // Brighter sign + soft flicker when the player stands in front of the door.
  const signRef = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const m = signRef.current?.material as THREE.MeshBasicMaterial | undefined
    if (!m) return
    const base = lit ? 2.2 : status === 'closed' ? 0.9 : 0.5
    const boost = highlighted ? 1.0 + Math.sin(clock.elapsedTime * 4) * 0.15 : 0
    const flicker = status === 'suspended' && Math.sin(clock.elapsedTime * 13.1) > 0.92 ? 0.4 : 0
    m.color.setScalar(base + boost + flicker)
  })

  return (
    <group position={[plot.x, 0, plot.side * 12]} rotation={[0, rot, 0]}>
      {/* body */}
      <mesh position={[0, H / 2, -D / 2]} material={[mats.facade, mats.facade, mats.roof, mats.roof, mats.wall, mats.facade]}>
        <boxGeometry args={[w, H, D]} />
      </mesh>
      {/* upper facade (front) */}
      <mesh position={[0, GROUND_H + (H - GROUND_H) / 2, 0.02]} material={mats.facade}>
        <planeGeometry args={[w, H - GROUND_H]} />
      </mesh>
      {/* cornice + floor band */}
      <mesh position={[0, H + 0.15, 0.1]} material={mats.trim}><boxGeometry args={[w + 0.3, 0.3, 0.5]} /></mesh>
      <mesh position={[0, GROUND_H, 0.18]} material={mats.trim}><boxGeometry args={[w + 0.1, 0.22, 0.36]} /></mesh>

      <Storefront w={w} id={id} mats={mats} status={status} detail={detail} />

      {/* main sign over the storefront */}
      <mesh ref={signRef} position={[0, GROUND_H + 1.05, 0.32]} material={mats.sign}>
        <planeGeometry args={[Math.min(w - 1, 9.5), (Math.min(w - 1, 9.5)) / 4]} />
      </mesh>

      {/* blade sign with the logo */}
      <group position={[w / 2 - 0.5, GROUND_H + 2.6, 0.9]}>
        <mesh position={[0, 0, -0.45]} material={mats.trim}><boxGeometry args={[0.08, 0.08, 0.9]} /></mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} material={mats.logo}><circleGeometry args={[0.75, 40]} /></mesh>
        <mesh rotation={[0, -Math.PI / 2, 0]} material={mats.logo}><circleGeometry args={[0.75, 40]} /></mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} material={mats.neon}><torusGeometry args={[0.78, 0.03, 8, 48]} /></mesh>
      </group>

      {/* roofline neon outline */}
      {detail && lit && (
        <mesh position={[0, H + 0.33, 0.36]} material={mats.accent}><boxGeometry args={[w + 0.3, 0.05, 0.05]} /></mesh>
      )}

      <ArchetypeDetails plot={plot} id={id} mats={mats} H={H} status={status} detail={detail} />

      {status === 'pending' && <Scaffolding w={w} H={H} />}

      {/* light spill on the sidewalk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 2.3]} renderOrder={2}>
        <planeGeometry args={[w * 0.95, 5]} />
        <meshBasicMaterial map={glowTexture()} color={new THREE.Color(lit ? id.glass : '#000').multiplyScalar(lit ? 0.55 : 0)} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>

      {highlighted && <EntranceRing color={status === 'open' ? '#3fe0f0' : '#ffb54a'} />}
    </group>
  )
}

type Mats = Record<'facade' | 'wall' | 'roof' | 'trim' | 'glass' | 'sign' | 'logo' | 'neon' | 'accent', THREE.Material>

function Storefront({ w, id, mats, status, detail }: { w: number; id: Identity; mats: Mats; status: string; detail: boolean }) {
  const doorW = 1.6
  const glassW = (w - doorW - 1.6) / 2
  const arched = id.archetype === 'trattoria' || id.archetype === 'souk'
  return (
    <group>
      {/* ground floor wall */}
      <mesh position={[0, GROUND_H / 2, 0.01]} material={mats.wall}><planeGeometry args={[w, GROUND_H]} /></mesh>
      {/* two display windows */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (doorW / 2 + 0.4 + glassW / 2), 0, 0]}>
          <mesh position={[0, 0.6 + 1.35, 0.04]} material={mats.glass}><planeGeometry args={[glassW, 2.7]} /></mesh>
          {arched && <mesh position={[0, 3.3, 0.04]} material={mats.glass}><circleGeometry args={[glassW / 2, 24, 0, Math.PI]} /></mesh>}
          <mesh position={[0, 0.3, 0.12]} material={mats.trim}><boxGeometry args={[glassW + 0.2, 0.6, 0.24]} /></mesh>
          {detail && <mesh position={[0, 0.6 + 1.35, 0.06]} material={mats.trim}><boxGeometry args={[0.06, 2.7, 0.06]} /></mesh>}
        </group>
      ))}
      {/* door */}
      <mesh position={[0, 1.35, 0.03]} material={mats.glass}><planeGeometry args={[doorW, 2.7]} /></mesh>
      {arched && <mesh position={[0, 2.7, 0.03]} material={mats.glass}><circleGeometry args={[doorW / 2, 24, 0, Math.PI]} /></mesh>}
      <mesh position={[0, 2.85 + (arched ? doorW / 2 : 0), 0.1]} material={mats.trim}><boxGeometry args={[doorW + 0.4, 0.14, 0.2]} /></mesh>
      <mesh position={[-doorW / 2 - 0.08, 1.4, 0.1]} material={mats.trim}><boxGeometry args={[0.14, 2.8, 0.2]} /></mesh>
      <mesh position={[doorW / 2 + 0.08, 1.4, 0.1]} material={mats.trim}><boxGeometry args={[0.14, 2.8, 0.2]} /></mesh>
      {/* step */}
      <mesh position={[0, 0.06, 0.45]} material={mats.trim}><boxGeometry args={[doorW + 1, 0.12, 0.9]} /></mesh>
      {status === 'suspended' && (
        <mesh position={[0, 1.9, 0.2]}>
          <planeGeometry args={[w - 0.4, 3.8]} />
          <meshStandardMaterial map={shutterTexture()} roughness={0.6} metalness={0.5} />
        </mesh>
      )}
    </group>
  )
}

function ArchetypeDetails({ plot, id, mats, H, status, detail }: { plot: Plot; id: Identity; mats: Mats; H: number; status: string; detail: boolean }) {
  const w = plot.width
  const lit = status === 'open'
  switch (id.archetype) {
    case 'trattoria':
      return (
        <group>
          <Awning w={w - 0.8} y={GROUND_H - 0.25} tex={stripeTexture('#2f5d45', '#efe4c8')} depth={1.8} />
          {detail && <StringLights w={w - 1} y={GROUND_H - 0.1} z={1.9} color="#ffcf8a" lit={lit} />}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (w / 2 - 0.7), 0, 0.7]}>
              <mesh position={[0, 0.4, 0]}><boxGeometry args={[0.8, 0.8, 0.8]} /><meshStandardMaterial color="#8a4b32" roughness={0.9} /></mesh>
              <mesh position={[0, 1.45, 0]}><icosahedronGeometry args={[0.6, 0]} /><meshStandardMaterial color="#3f5f3a" roughness={0.9} flatShading /></mesh>
            </group>
          ))}
        </group>
      )
    case 'izakaya':
      return (
        <group>
          {/* timber louvres over the upper facade */}
          {detail && Array.from({ length: Math.floor(w / 0.55) }).map((_, i) => (
            <mesh key={i} position={[-w / 2 + 0.3 + i * 0.55, GROUND_H + (H - GROUND_H) / 2, 0.12]} material={mats.trim}>
              <boxGeometry args={[0.1, H - GROUND_H - 0.4, 0.14]} />
            </mesh>
          ))}
          {/* tiled eave */}
          <mesh position={[0, GROUND_H - 0.05, 0.8]} rotation={[0.35, 0, 0]}><boxGeometry args={[w, 0.12, 1.7]} /><meshStandardMaterial color="#1c1a1f" roughness={0.6} /></mesh>
          {/* noren curtain */}
          {[-0.55, 0, 0.55].map((x) => (
            <mesh key={x} position={[x, 2.35, 0.35]}><planeGeometry args={[0.5, 1]} /><meshStandardMaterial color="#20243f" roughness={1} side={THREE.DoubleSide} /></mesh>
          ))}
          {/* paper lanterns */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 1.6, 3.2, 0.7]}>
              <mesh><cylinderGeometry args={[0.32, 0.32, 0.75, 16]} /><primitive object={neonMat(s > 0 ? '#ff4a4a' : '#ffe2b8', lit ? 2.2 : 0.3)} attach="material" /></mesh>
              <mesh position={[0, 0.42, 0]} material={mats.roof}><cylinderGeometry args={[0.2, 0.2, 0.1, 12]} /></mesh>
            </group>
          ))}
        </group>
      )
    case 'souk':
      return (
        <group>
          {/* mashrabiya screens over the upper windows */}
          {detail && Array.from({ length: plot.floors }).map((_, f) => (
            <mesh key={f} position={[0, GROUND_H + f * FLOOR_H + FLOOR_H / 2, 0.16]}>
              <planeGeometry args={[w * 0.82, FLOOR_H * 0.72]} />
              <meshStandardMaterial color="#5a3b22" alphaMap={latticeTexture()} transparent alphaTest={0.4} roughness={0.8} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {/* crenellation */}
          {Array.from({ length: Math.floor(w / 1.1) }).map((_, i) => (
            <mesh key={i} position={[-w / 2 + 0.55 + i * 1.1, H + 0.6, -0.2]} material={mats.wall}><boxGeometry args={[0.6, 0.6, 0.5]} /></mesh>
          ))}
          {/* brass lanterns */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 1.3, 3.1, 0.55]}><octahedronGeometry args={[0.28, 0]} /><primitive object={neonMat('#ffb54a', lit ? 2.6 : 0.3)} attach="material" /></mesh>
          ))}
          <Awning w={3.6} y={GROUND_H - 0.4} tex={stripeTexture('#7a5532', '#d8c29a')} depth={1.2} />
        </group>
      )
    case 'patisserie':
      return (
        <group>
          <ScallopAwning w={w - 0.6} y={GROUND_H - 0.2} color={id.neon} trim={id.trim} />
          {/* cakes in the display windows */}
          {detail && [-1, 1].map((s) => Array.from({ length: 3 }).map((_, i) => (
            <mesh key={`${s}${i}`} position={[s * (2.4 + i * 0.7 - 0.7), 1.25, -0.2]}>
              <cylinderGeometry args={[0.22, 0.24, 0.26, 16]} />
              <meshStandardMaterial color={['#ffd1e1', '#fff1d6', '#d8c4ff'][i]} emissive={['#ff9cc0', '#ffcf8a', '#b6a2ff'][i]} emissiveIntensity={lit ? 0.6 : 0.05} />
            </mesh>
          )))}
        </group>
      )
    case 'grillhouse':
      return (
        <group>
          <mesh position={[w / 2 - 1.5, H + 1.6, -3]} material={mats.wall}><boxGeometry args={[1.2, 3.2, 1.2]} /></mesh>
          <Ember position={[w / 2 - 1.5, H + 3.3, -3]} lit={lit} />
          {/* metal canopy */}
          <mesh position={[0, GROUND_H - 0.3, 1]}><boxGeometry args={[w - 0.4, 0.12, 2]} /><meshStandardMaterial color="#2a2a2e" metalness={0.8} roughness={0.35} /></mesh>
          {detail && <mesh position={[0, GROUND_H - 0.42, 1.98]} material={mats.accent}><boxGeometry args={[w - 0.4, 0.05, 0.05]} /></mesh>}
          {/* fire glow in the window */}
          <FireGlow w={w} lit={lit} />
        </group>
      )
    case 'pharmacy':
      return (
        <group>
          {/* glass curtain bands */}
          <mesh position={[0, GROUND_H - 0.35, 1.1]}><boxGeometry args={[w - 0.2, 0.18, 2.2]} /><meshStandardMaterial color="#e9eef2" roughness={0.3} metalness={0.3} /></mesh>
          <mesh position={[0, GROUND_H - 0.47, 2.18]} material={mats.neon}><boxGeometry args={[w - 0.2, 0.04, 0.04]} /></mesh>
          <PharmacyCross position={[-w / 2 + 1, GROUND_H + 2.2, 0.9]} color={id.neon} lit={status !== 'pending'} />
        </group>
      )
    case 'bistro':
      return (
        <group>
          <mesh position={[0, GROUND_H - 0.3, 0.9]}><boxGeometry args={[w - 1, 0.1, 1.8]} /><meshStandardMaterial color="#b8925a" metalness={0.85} roughness={0.3} /></mesh>
          {detail && [-1, 1].map((s) => (
            <mesh key={s} position={[s * (w / 2 - 0.25), H / 2, 0.15]} material={mats.trim}><boxGeometry args={[0.12, H, 0.12]} /></mesh>
          ))}
          {detail && Array.from({ length: plot.floors }).map((_, f) => (
            <mesh key={f} position={[0, GROUND_H + 0.6 + f * FLOOR_H, 0.35]}><boxGeometry args={[w * 0.7, 0.06, 0.6]} /><meshStandardMaterial color="#1d1f26" metalness={0.7} roughness={0.4} /></mesh>
          ))}
        </group>
      )
    default: // diner
      return (
        <group>
          <mesh position={[0, GROUND_H - 0.1, 0.3]}><boxGeometry args={[w, 0.4, 0.6]} /><meshStandardMaterial color="#c9d1de" metalness={0.9} roughness={0.25} /></mesh>
          <mesh position={[0, 0.1, 0.25]} material={mats.accent}><boxGeometry args={[w, 0.05, 0.05]} /></mesh>
          {detail && <mesh position={[-w / 2 + 0.05, GROUND_H / 2 + 0.5, 0.3]} material={mats.neon}><boxGeometry args={[0.05, GROUND_H - 1, 0.05]} /></mesh>}
          {detail && <mesh position={[w / 2 - 0.05, GROUND_H / 2 + 0.5, 0.3]} material={mats.neon}><boxGeometry args={[0.05, GROUND_H - 1, 0.05]} /></mesh>}
        </group>
      )
  }
}

function Awning({ w, y, tex, depth }: { w: number; y: number; tex: THREE.Texture; depth: number }) {
  const t = useMemo(() => { const c = tex.clone(); c.wrapS = THREE.RepeatWrapping; c.repeat.set(w / 1.2, 1); c.needsUpdate = true; return c }, [tex, w])
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, -depth * 0.22, depth / 2]} rotation={[0.45, 0, 0]}>
        <planeGeometry args={[w, depth]} />
        <meshStandardMaterial map={t} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -depth * 0.44 - 0.12, depth - 0.05]}>
        <planeGeometry args={[w, 0.28]} />
        <meshStandardMaterial map={t} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function ScallopAwning({ w, y, color, trim }: { w: number; y: number; color: string; trim: string }) {
  const n = Math.floor(w / 0.8)
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, -0.25, 0.7]} rotation={[0.5, 0, 0]}><planeGeometry args={[w, 1.5]} /><meshStandardMaterial color={trim} roughness={0.8} side={THREE.DoubleSide} /></mesh>
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[-w / 2 + 0.4 + i * 0.8, -0.62, 1.36]} rotation={[0, 0, Math.PI]}>
          <circleGeometry args={[0.4, 16, 0, Math.PI]} />
          <meshStandardMaterial color={i % 2 ? color : trim} emissive={i % 2 ? color : '#000'} emissiveIntensity={0.25} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function StringLights({ w, y, z, color, lit }: { w: number; y: number; z: number; color: string; lit: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = 18
  const mat = useMemo(() => neonMat(color, lit ? 3 : 0.2), [color, lit])
  useLayoutEffect(() => {
    {
      const m = ref.current; if (!m) return
      const o = new THREE.Object3D()
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        o.position.set(-w / 2 + t * w, y - 0.35 * Math.sin(t * Math.PI * 2) ** 2 - 0.2, z)
        o.updateMatrix(); m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  }, [w, y, z])
  return <instancedMesh ref={ref} args={[undefined, mat, n]}><sphereGeometry args={[0.06, 8, 6]} /></instancedMesh>
}

function Ember({ position, lit }: { position: [number, number, number]; lit: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => neonMat('#ff6a2a', 2.5), [])
  useFrame(({ clock }) => {
    if (!ref.current) return
    const k = lit ? 2 + Math.sin(clock.elapsedTime * 3.1) * 0.6 + Math.sin(clock.elapsedTime * 7.7) * 0.3 : 0.2
    ;(ref.current.material as THREE.MeshBasicMaterial).color.set('#ff6a2a').multiplyScalar(k)
  })
  return <mesh ref={ref} position={position} material={mat}><boxGeometry args={[1, 0.15, 1]} /></mesh>
}

function FireGlow({ w, lit }: { w: number; lit: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const m = ref.current?.material as THREE.MeshBasicMaterial | undefined
    if (!m) return
    const k = lit ? 0.5 + Math.sin(clock.elapsedTime * 5.3) * 0.15 + Math.sin(clock.elapsedTime * 11) * 0.08 : 0
    m.opacity = k
  })
  return (
    <mesh ref={ref} position={[-(w / 4 + 0.6), 1.2, 0.06]}>
      <planeGeometry args={[w / 2 - 1.6, 1.4]} />
      <meshBasicMaterial color="#ff7a2e" transparent opacity={0.5} blending={THREE.AdditiveBlending} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

function PharmacyCross({ position, color, lit }: { position: [number, number, number]; color: string; lit: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const mat = useMemo(() => neonMat(color, lit ? 3.2 : 0.3), [color, lit])
  useFrame(({ clock }) => { if (ref.current) ref.current.rotation.y = Math.PI / 2 + Math.sin(clock.elapsedTime * 0.8) * 0.5 })
  return (
    <group ref={ref} position={position}>
      <mesh material={mat}><boxGeometry args={[0.3, 1.1, 0.12]} /></mesh>
      <mesh material={mat}><boxGeometry args={[1.1, 0.3, 0.12]} /></mesh>
    </group>
  )
}

function Scaffolding({ w, H }: { w: number; H: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => {
    const list: [number, number, number, number, number, number][] = []
    const cols = Math.floor(w / 2.2) + 1
    for (let i = 0; i < cols; i++) list.push([-w / 2 + i * (w / (cols - 1)), H / 2, 1.2, 0.08, H, 0.08])
    for (let y = 2; y < H; y += 2.4) list.push([0, y, 1.2, w, 0.08, 0.08], [0, y - 0.1, 0.8, w, 0.06, 0.9])
    return list
  }, [w, H])
  useLayoutEffect(() => {
    {
      const m = ref.current; if (!m) return
      const o = new THREE.Object3D()
      parts.forEach(([x, y, z, sx, sy, sz], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
      m.instanceMatrix.needsUpdate = true
    }
  }, [parts])
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, parts.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#b08a4a" roughness={0.7} metalness={0.4} />
      </instancedMesh>
      <mesh position={[0, H * 0.55, 1.25]}>
        <planeGeometry args={[w, H * 0.7]} />
        <meshStandardMaterial color="#3a4a6a" transparent opacity={0.28} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[w / 2 - 0.8, 2.8, 1.4]}><sphereGeometry args={[0.12, 8, 8]} /><meshBasicMaterial color={new THREE.Color('#ffb54a').multiplyScalar(4)} toneMapped={false} /></mesh>
    </group>
  )
}

function EntranceRing({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = (clock.elapsedTime * 0.8) % 1
    ref.current.scale.setScalar(0.8 + t * 0.9)
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 1 - t
  })
  return (
    <group position={[0, 0.05, 1.6]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh><ringGeometry args={[0.9, 1.0, 48]} /><meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2.5)} toneMapped={false} transparent opacity={0.9} /></mesh>
      <mesh ref={ref}><ringGeometry args={[0.95, 1.05, 48]} /><meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2)} toneMapped={false} transparent /></mesh>
    </group>
  )
}

/** A neighbourhood building with no business: apartments or offices that give the street depth. */
export function FillerBuilding({ plot, quality }: { plot: Plot; quality: Quality }) {
  const r = useMemo(() => rand(plot.seed), [plot.seed])
  const conf = useMemo(() => {
    const walls = ['#2b3142', '#3a3340', '#33393f', '#463b35', '#2e3a44', '#3d4250']
    const wall = walls[Math.floor(r() * walls.length)]
    const floors = plot.floors + 1
    const H = GROUND_H + floors * FLOOR_H
    const tex = facadeTextures(plot.seed, floors, wall, '#ffd39a', r() > 0.5 ? 'grid' : 'tall')
    const facade = new THREE.MeshStandardMaterial({ map: tex.color, emissiveMap: tex.emissive, emissive: new THREE.Color('#fff'), emissiveIntensity: 0.95, roughness: 0.85 })
    const roof = new THREE.MeshStandardMaterial({ color: '#12151f', roughness: 1 })
    const lobby = new THREE.MeshStandardMaterial({ color: '#0b0f18', emissive: new THREE.Color(r() > 0.5 ? '#ffd8a8' : '#bfe3ff'), emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.5 })
    return { H, facade, roof, lobby, tank: r() > 0.5, ac: Math.floor(r() * 3) }
  }, [plot.seed, plot.floors, r])
  const w = plot.width
  const rot = plot.side === 1 ? Math.PI : 0
  return (
    <group position={[plot.x, 0, plot.side * 12]} rotation={[0, rot, 0]}>
      <mesh position={[0, conf.H / 2, -PLOT_D / 2]} material={[conf.facade, conf.facade, conf.roof, conf.roof, conf.facade, conf.facade]}>
        <boxGeometry args={[w, conf.H, PLOT_D]} />
      </mesh>
      <mesh position={[0, 1.6, 0.03]} material={conf.lobby}><planeGeometry args={[3.2, 3]} /></mesh>
      <mesh position={[0, 3.25, 0.25]}><boxGeometry args={[4.2, 0.12, 0.7]} /><meshStandardMaterial color="#1a1e29" roughness={0.6} /></mesh>
      {quality !== 'low' && conf.tank && (
        <mesh position={[w / 4, conf.H + 1, -PLOT_D / 2]}><cylinderGeometry args={[0.9, 0.9, 2, 12]} /><meshStandardMaterial color="#2a2f3a" roughness={0.9} /></mesh>
      )}
      {quality !== 'low' && Array.from({ length: conf.ac }).map((_, i) => (
        <mesh key={i} position={[-w / 4 + i * 1.4, conf.H + 0.4, -3]}><boxGeometry args={[1, 0.8, 1]} /><meshStandardMaterial color="#3a404c" roughness={0.7} /></mesh>
      ))}
      {/* aviation light */}
      <mesh position={[-w / 2 + 0.5, conf.H + 0.3, -1]}><sphereGeometry args={[0.1, 6, 6]} /><meshBasicMaterial color={new THREE.Color('#ff3b3b').multiplyScalar(3)} toneMapped={false} /></mesh>
    </group>
  )
}

export function useHighlight(plotBusinessId: number | undefined) {
  return useCity((s) => plotBusinessId !== undefined && s.nearbyId === plotBusinessId)
}

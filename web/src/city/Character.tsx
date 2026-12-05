// A stylised walker built from simple shapes with a procedural walk cycle (no downloaded model).
// The same rig is used for the player (a DeliGo courier with a glowing branded bag)
// and for the pedestrians (different outfits).
import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import * as THREE from 'three'

export interface Outfit { skin: string; top: string; bottom: string; shoes: string; hair: string; bag?: boolean; accent?: string }

export interface CharacterHandle {
  /** Advance the walk cycle. speed is metres/second; dt in seconds. */
  animate: (dt: number, speed: number, t: number) => void
  group: THREE.Group | null
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10)

export const Character = forwardRef<CharacterHandle, { outfit: Outfit; scale?: number }>(function Character({ outfit, scale = 1 }, ref) {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const kneeL = useRef<THREE.Group>(null)
  const kneeR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const phase = useRef(Math.random() * 10)
  const blend = useRef(0)

  const m = useMemo(() => ({
    skin: new THREE.MeshStandardMaterial({ color: outfit.skin, roughness: 0.6 }),
    top: new THREE.MeshStandardMaterial({ color: outfit.top, roughness: 0.75 }),
    bottom: new THREE.MeshStandardMaterial({ color: outfit.bottom, roughness: 0.85 }),
    shoes: new THREE.MeshStandardMaterial({ color: outfit.shoes, roughness: 0.5 }),
    hair: new THREE.MeshStandardMaterial({ color: outfit.hair, roughness: 0.9 }),
    accent: new THREE.MeshBasicMaterial({ color: new THREE.Color(outfit.accent || '#3fe0f0').multiplyScalar(2.6), toneMapped: false }),
    bag: new THREE.MeshStandardMaterial({ color: '#10172a', roughness: 0.5, metalness: 0.2 }),
  }), [outfit])

  const geo = useMemo(() => ({
    torso: capsule(0.2, 0.42), hip: capsule(0.17, 0.12), upperArm: capsule(0.065, 0.26), foreArm: capsule(0.058, 0.24),
    thigh: capsule(0.085, 0.34), shin: capsule(0.075, 0.32), head: new THREE.SphereGeometry(0.15, 20, 16),
    hair: new THREE.SphereGeometry(0.158, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), foot: new THREE.BoxGeometry(0.11, 0.08, 0.24),
    hand: new THREE.SphereGeometry(0.055, 10, 8), neck: new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10),
  }), [])

  useImperativeHandle(ref, () => ({
    get group() { return root.current },
    animate(dt, speed, t) {
      const moving = Math.min(1, speed / 2.2)
      blend.current += (moving - blend.current) * Math.min(1, dt * 8)
      const k = blend.current
      const run = Math.min(1, Math.max(0, (speed - 4) / 4))
      phase.current += dt * (4.2 + speed * 1.15)
      const p = phase.current
      const swing = (0.55 + run * 0.25) * k
      if (legL.current && legR.current && kneeL.current && kneeR.current) {
        legL.current.rotation.x = Math.sin(p) * swing
        legR.current.rotation.x = -Math.sin(p) * swing
        kneeL.current.rotation.x = Math.max(0, -Math.sin(p - 0.9)) * (0.9 + run * 0.5) * k
        kneeR.current.rotation.x = Math.max(0, Math.sin(p - 0.9)) * (0.9 + run * 0.5) * k
      }
      if (armL.current && armR.current) {
        armL.current.rotation.x = -Math.sin(p) * swing * 0.8
        armR.current.rotation.x = Math.sin(p) * swing * 0.8
        armL.current.rotation.z = 0.08 + run * 0.1
        armR.current.rotation.z = -0.08 - run * 0.1
      }
      if (body.current) {
        const idle = Math.sin(t * 1.6) * 0.008 * (1 - k)
        body.current.position.y = Math.abs(Math.cos(p)) * 0.045 * k + idle
        body.current.rotation.x = 0.06 * k + run * 0.1
        body.current.rotation.y = Math.sin(p) * 0.06 * k
      }
      if (head.current) head.current.rotation.y = -Math.sin(p) * 0.05 * k
    },
  }), [])

  return (
    <group ref={root} scale={scale}>
      <group ref={body}>
        {/* legs (hip pivots at y = 0.92) */}
        {([[legL, kneeL, -0.1], [legR, kneeR, 0.1]] as const).map(([leg, knee, x], i) => (
          <group key={i} ref={leg} position={[x, 0.92, 0]}>
            <mesh geometry={geo.thigh} material={m.bottom} position={[0, -0.22, 0]} />
            <group ref={knee} position={[0, -0.46, 0]}>
              <mesh geometry={geo.shin} material={m.bottom} position={[0, -0.21, 0]} />
              <mesh geometry={geo.foot} material={m.shoes} position={[0, -0.43, 0.05]} />
            </group>
          </group>
        ))}
        <mesh geometry={geo.hip} material={m.bottom} position={[0, 0.98, 0]} rotation={[0, 0, Math.PI / 2]} />
        <mesh geometry={geo.torso} material={m.top} position={[0, 1.28, 0]} scale={[1.05, 1, 0.72]} />
        {/* jacket trim */}
        <mesh material={m.accent} position={[0, 1.13, 0.14]}><boxGeometry args={[0.34, 0.025, 0.02]} /></mesh>
        <mesh geometry={geo.neck} material={m.skin} position={[0, 1.57, 0]} />
        <group ref={head} position={[0, 1.72, 0]}>
          <mesh geometry={geo.head} material={m.skin} />
          <mesh geometry={geo.hair} material={m.hair} position={[0, 0.02, -0.01]} rotation={[-0.25, 0, 0]} />
        </group>
        {/* arms (shoulder pivots) */}
        {([[armL, -0.27], [armR, 0.27]] as const).map(([arm, x], i) => (
          <group key={i} ref={arm} position={[x, 1.48, 0]}>
            <mesh geometry={geo.upperArm} material={m.top} position={[0, -0.17, 0]} />
            <mesh geometry={geo.foreArm} material={m.skin} position={[0, -0.44, 0.02]} />
            <mesh geometry={geo.hand} material={m.skin} position={[0, -0.62, 0.03]} />
          </group>
        ))}
        {outfit.bag && (
          <group position={[0, 1.3, -0.24]}>
            <mesh material={m.bag}><boxGeometry args={[0.44, 0.46, 0.3]} /></mesh>
            <mesh material={m.accent} position={[0, 0.06, -0.152]}><boxGeometry args={[0.3, 0.05, 0.01]} /></mesh>
            <mesh material={m.accent} position={[0, -0.04, -0.152]}><circleGeometry args={[0.05, 16]} /></mesh>
            <mesh material={m.bag} position={[0, 0.25, 0]}><boxGeometry args={[0.46, 0.04, 0.32]} /></mesh>
          </group>
        )}
      </group>
      {/* soft contact shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} renderOrder={1}>
        <circleGeometry args={[0.42, 24]} />
        <meshBasicMaterial color="#000" transparent opacity={0.45} depthWrite={false} />
      </mesh>
    </group>
  )
})

export const PLAYER_OUTFIT: Outfit = { skin: '#c99a76', top: '#1e2a48', bottom: '#20232d', shoes: '#e9e4d8', hair: '#1a1412', bag: true, accent: '#3fe0f0' }

export const PEDESTRIAN_OUTFITS: Outfit[] = [
  { skin: '#8d5f45', top: '#6b2f3a', bottom: '#2a2d38', shoes: '#141414', hair: '#0e0b0a', accent: '#ff5fa2' },
  { skin: '#e0b896', top: '#cfc4ab', bottom: '#3a3f52', shoes: '#4a3a2a', hair: '#5a3a22', accent: '#ffb54a' },
  { skin: '#b07a58', top: '#2f4a3e', bottom: '#1f2230', shoes: '#ddd', hair: '#1a1a1a', accent: '#5ef2b0' },
  { skin: '#d6a985', top: '#3b3566', bottom: '#2c2a2a', shoes: '#222', hair: '#2e1d12', accent: '#8b7cf6' },
  { skin: '#6f4a36', top: '#a8553a', bottom: '#263042', shoes: '#efe8dc', hair: '#0b0b0b', accent: '#ff7a6b' },
  { skin: '#f0cfb2', top: '#24344f', bottom: '#5b5b66', shoes: '#151515', hair: '#c8a26a', accent: '#3fe0f0' },
]

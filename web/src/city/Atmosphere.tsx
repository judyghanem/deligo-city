// Sky, stars, moon, the distant skyline, and the lighting rig.
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import type { CityLayout } from './layout'
import { labelTexture, towerTexture } from './textures'
import { rand } from '../lib/brand'
import type { Quality } from '../store/city'

const skyVert = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`
const skyFrag = `
varying vec3 vDir;
void main(){
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 zenith = vec3(0.012, 0.02, 0.055);
  vec3 mid = vec3(0.04, 0.05, 0.13);
  vec3 horizon = vec3(0.19, 0.09, 0.26);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.18, h));
  col = mix(col, zenith, smoothstep(0.18, 0.75, h));
  // city glow on the horizon
  col += vec3(0.25, 0.12, 0.06) * exp(-abs(h) * 14.0) * 0.6;
  gl_FragColor = vec4(col, 1.0);
}`

export function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false }), [])
  const stars = useMemo(() => {
    const r = rand(42); const n = 900; const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const th = r() * Math.PI * 2; const ph = Math.acos(0.15 + r() * 0.85)
      pos.set([Math.sin(ph) * Math.cos(th) * 420, Math.cos(ph) * 420, Math.sin(ph) * Math.sin(th) * 420], i * 3)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return g
  }, [])
  const group = useRef<THREE.Group>(null)
  useFrame(({ camera }) => { group.current?.position.copy(camera.position) })
  return (
    <group ref={group}>
      <mesh material={mat} renderOrder={-10}><sphereGeometry args={[450, 32, 16]} /></mesh>
      <points geometry={stars} renderOrder={-9}>
        <pointsMaterial size={1.3} sizeAttenuation={false} color="#dfe6ff" transparent opacity={0.8} fog={false} depthWrite={false} />
      </points>
      <mesh position={[-160, 210, -260]} renderOrder={-8}>
        <circleGeometry args={[14, 48]} />
        <meshBasicMaterial color={new THREE.Color('#f3ecd8').multiplyScalar(1.6)} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}

/** Distant towers on both sides of the district, with lit windows and aviation lights. */
export function Skyline({ layout, quality }: { layout: CityLayout; quality: Quality }) {
  const towers = useMemo(() => {
    const r = rand(9)
    const list: { x: number; z: number; w: number; d: number; h: number; v: number }[] = []
    const count = quality === 'low' ? 46 : quality === 'medium' ? 80 : 120
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1
      const z = side * (34 + r() * 90)
      const x = -60 + r() * (layout.maxX + 120)
      const h = 18 + r() * r() * 90
      list.push({ x, z, w: 8 + r() * 14, d: 8 + r() * 14, h, v: Math.floor(r() * 4) })
    }
    return list
  }, [layout.maxX, quality])

  return (
    <group>
      {[0, 1, 2, 3].map((v) => <TowerSet key={v} towers={towers.filter((t) => t.v === v)} variant={v} />)}
      <Beacons towers={towers} />
      <Billboard position={[layout.maxX * 0.35, 46, -70]} text="Order from the street" sub="DeliGo · Night District" color="#ff5fa2" />
      <Billboard position={[layout.maxX * 0.7, 52, 74]} rot={Math.PI} text="Lights on. Doors open." sub="Walk in · Order out" color="#3fe0f0" />
    </group>
  )
}

function TowerSet({ towers, variant }: { towers: { x: number; z: number; w: number; d: number; h: number }[]; variant: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => {
    const t = towerTexture(variant).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); t.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color: '#2a3248', map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.1, roughness: 0.8 })
  }, [variant])
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return
    const o = new THREE.Object3D()
    towers.forEach((t, i) => { o.position.set(t.x, t.h / 2, t.z); o.scale.set(t.w, t.h, t.d); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere()
  }, [towers])
  return <instancedMesh ref={ref} args={[undefined, mat, towers.length]}><boxGeometry args={[1, 1, 1]} /></instancedMesh>
}

function Beacons({ towers }: { towers: { x: number; z: number; h: number }[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const tall = useMemo(() => towers.filter((t) => t.h > 45), [towers])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b3b').multiplyScalar(4), toneMapped: false }), [])
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return
    const o = new THREE.Object3D()
    tall.forEach((t, i) => { o.position.set(t.x, t.h + 0.6, t.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere()
  }, [tall])
  useFrame(({ clock }) => { mat.color.set('#ff3b3b').multiplyScalar(Math.sin(clock.elapsedTime * 2.2) > 0.2 ? 4 : 0.3) })
  return <instancedMesh ref={ref} args={[undefined, mat, tall.length]}><sphereGeometry args={[0.6, 8, 6]} /></instancedMesh>
}

function Billboard({ position, rot = 0, text, sub, color }: { position: [number, number, number]; rot?: number; text: string; sub: string; color: string }) {
  const tex = useMemo(() => labelTexture(text, color, sub), [text, color, sub])
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 0, -0.3]}><boxGeometry args={[34, 7.5, 0.4]} /><meshStandardMaterial color="#0c101b" /></mesh>
      <mesh><planeGeometry args={[33, 6.2]} /><meshBasicMaterial map={tex} transparent toneMapped={false} color={new THREE.Color('#fff').multiplyScalar(1.4)} /></mesh>
    </group>
  )
}

export function Lights({ quality }: { quality: Quality }) {
  return (
    <>
      <hemisphereLight args={['#33406e', '#0b0d16', 0.65]} />
      <ambientLight intensity={0.12} color="#8090c0" />
      <directionalLight position={[-60, 90, -40]} intensity={0.55} color="#9fb4ff" />
      {quality !== 'low' && (
        // A custom night environment built from glowing panels (no downloaded HDRI):
        // it gives the wet road and glass their cyan / violet / amber reflections.
        <Environment resolution={128} frames={1}>
          <color attach="background" args={['#050812']} />
          <Lightformer form="rect" intensity={2.2} color="#3fe0f0" position={[0, 6, -30]} scale={[60, 2, 1]} />
          <Lightformer form="rect" intensity={1.8} color="#b45cff" position={[0, 8, 30]} rotation-y={Math.PI} scale={[60, 2, 1]} />
          <Lightformer form="rect" intensity={2.4} color="#ffb54a" position={[30, 3, 0]} rotation-y={-Math.PI / 2} scale={[40, 3, 1]} />
          <Lightformer form="ring" intensity={1.2} color="#ff5fa2" position={[-30, 12, 0]} rotation-y={Math.PI / 2} scale={10} />
          <Lightformer form="rect" intensity={0.6} color="#9fb4ff" position={[0, 40, 0]} rotation-x={Math.PI / 2} scale={[80, 80, 1]} />
        </Environment>
      )}
    </>
  )
}

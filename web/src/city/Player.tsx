// Third-person walker: camera-relative movement, smooth acceleration and turning,
// collision with buildings / street furniture / map edges, a follow camera that never
// clips into buildings, proximity detection for doors, enter-walk and fast travel.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Character, PLAYER_OUTFIT, type CharacterHandle } from './Character'
import { collide, rayBoxes, type CityLayout } from './layout'
import { input } from './input'
import { live, useCity } from '../store/city'

const WALK = 4.2
const RUN = 7.6
const ENTER_RADIUS = 3.6

const savedPose = { x: NaN, z: 0, heading: 0, yaw: 0 }

function angleLerp(a: number, b: number, t: number) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

export function Player({ layout, entering, onEnter, frozen }: {
  layout: CityLayout
  entering: number | null
  onEnter: (businessId: number) => void
  frozen: boolean
}) {
  const rig = useRef<CharacterHandle>(null)
  const group = useRef<THREE.Group>(null)
  const { camera } = useThree()

  const st = useRef({
    x: Number.isNaN(savedPose.x) ? layout.spawn.x : savedPose.x,
    z: Number.isNaN(savedPose.x) ? layout.spawn.z : savedPose.z,
    vx: 0, vz: 0,
    heading: Number.isNaN(savedPose.x) ? layout.spawn.heading : savedPose.heading,
    yaw: Number.isNaN(savedPose.x) ? -Math.PI / 2 : savedPose.yaw,
    pitch: 0.32, dist: 7.2, camDist: 7.2,
    lastInteract: input.interact,
    camPos: new THREE.Vector3(),
    init: false,
  })

  // keep the position when the scene unmounts (e.g. the 2D view) and comes back
  useEffect(() => () => { const s = st.current; Object.assign(savedPose, { x: s.x, z: s.z, heading: s.heading, yaw: s.yaw }) }, [])

  const teleportTo = useCity((s) => s.teleportTo)
  useEffect(() => {
    if (teleportTo == null) return
    const plot = layout.plots.find((p) => p.business?.business_id === teleportTo)
    if (plot) {
      const s = st.current
      s.x = plot.entrance.x; s.z = plot.entrance.z - plot.side * 2.6
      s.vx = s.vz = 0
      s.heading = plot.side === 1 ? 0 : Math.PI          // face the door
      s.yaw = plot.side === 1 ? Math.PI : 0               // camera behind the player
      s.init = false
    }
    useCity.getState().requestTeleport(null)
    useCity.setState({ targetId: teleportTo })
  }, [teleportTo, layout])

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = st.current
    const t = clock.elapsedTime

    // ---- camera input ----
    s.yaw -= input.look.dx * 0.0055
    s.pitch = THREE.MathUtils.clamp(s.pitch + input.look.dy * 0.0035, 0.08, 0.95)
    input.look.dx = input.look.dy = 0
    s.dist = THREE.MathUtils.clamp(s.dist + input.zoom, 3.6, 13)
    input.zoom = 0

    // ---- movement input (camera-relative) ----
    let fwd = 0; let right = 0
    let run = false
    let target = null as null | { x: number; z: number }
    if (entering != null) {
      const plot = layout.plots.find((p) => p.business?.business_id === entering)
      if (plot) target = { x: plot.entrance.x, z: plot.side * 11.6 }
    } else if (!frozen) {
      const k = input.keys
      if (k.has('w') || k.has('arrowup')) fwd += 1
      if (k.has('s') || k.has('arrowdown')) fwd -= 1
      if (k.has('d') || k.has('arrowright')) right += 1
      if (k.has('a') || k.has('arrowleft')) right -= 1
      run = k.has('shift')
      if (input.joy.active) { fwd += input.joy.y; right += input.joy.x; run = Math.hypot(input.joy.x, input.joy.y) > 0.92 }
    }
    const fx = -Math.sin(s.yaw); const fz = -Math.cos(s.yaw)
    const rx = Math.cos(s.yaw); const rz = -Math.sin(s.yaw)
    let dx = fx * fwd + rx * right; let dz = fz * fwd + rz * right
    if (target) { dx = target.x - s.x; dz = target.z - s.z }
    const mag = Math.hypot(dx, dz)
    let speed = 0
    if (mag > 0.02) {
      const inputMag = target ? Math.min(1, mag / 0.6) : Math.min(1, mag)
      speed = (run ? RUN : target ? 2.4 : WALK) * inputMag
      dx /= mag; dz /= mag
    } else { dx = dz = 0 }

    // smooth acceleration
    const acc = Math.min(1, dt * (speed > 0 ? 9 : 12))
    s.vx += (dx * speed - s.vx) * acc
    s.vz += (dz * speed - s.vz) * acc
    let nx = s.x + s.vx * dt; let nz = s.z + s.vz * dt
    ;[nx, nz] = collide(layout, nx, nz)
    const realSpeed = Math.hypot(nx - s.x, nz - s.z) / Math.max(dt, 1e-4)
    s.x = nx; s.z = nz
    if (Math.hypot(s.vx, s.vz) > 0.3) s.heading = angleLerp(s.heading, Math.atan2(s.vx, s.vz), Math.min(1, dt * 10))

    // walking forward slowly re-centres the camera behind the walker (unless the user just looked around)
    if (fwd > 0 && Math.abs(right) < 0.2 && performance.now() - input.lastLook > 1500 && !target) {
      s.yaw = angleLerp(s.yaw, s.heading + Math.PI, Math.min(1, dt * 0.9))
    }

    // ---- character ----
    if (group.current) { group.current.position.set(s.x, 0.12, s.z); group.current.rotation.y = s.heading }
    rig.current?.animate(dt, realSpeed, t)
    live.player.x = s.x; live.player.z = s.z; live.player.heading = s.heading; live.cameraYaw = s.yaw

    // ---- camera: orbit, avoid buildings, damped ----
    const wantDist = entering != null ? 3.4 : s.dist
    const cdx = Math.sin(s.yaw) * Math.cos(s.pitch); const cdz = Math.cos(s.yaw) * Math.cos(s.pitch)
    const len = Math.hypot(cdx, cdz)
    const free = rayBoxes(layout, s.x, s.z, cdx / len, cdz / len, wantDist * len) / len
    const dist = Math.max(2.2, Math.min(wantDist, free - 0.35))
    s.camDist += (dist - s.camDist) * Math.min(1, dt * (dist < s.camDist ? 14 : 3))
    const head = 1.55
    const desired = new THREE.Vector3(s.x + cdx * s.camDist, 0.12 + head + Math.sin(s.pitch) * s.camDist, s.z + cdz * s.camDist)
    if (!s.init) { s.camPos.copy(desired); s.init = true }
    s.camPos.lerp(desired, Math.min(1, dt * 7))
    camera.position.copy(s.camPos)
    camera.lookAt(s.x, 0.12 + head - 0.1, s.z)

    // ---- doors nearby ----
    let best: number | null = null; let bestD = ENTER_RADIUS
    for (const p of layout.plots) {
      if (!p.business) continue
      const d = Math.hypot(p.entrance.x - s.x, p.entrance.z - s.z)
      if (d < bestD) { bestD = d; best = p.business.business_id }
    }
    const store = useCity.getState()
    store.setNearby(best)
    if (best != null && store.targetId === best) store.setTarget(null)
    if (input.interact !== s.lastInteract) {
      s.lastInteract = input.interact
      if (best != null && entering == null && !frozen) onEnter(best)
    }
  })

  return <group ref={group}><Character ref={rig} outfit={PLAYER_OUTFIT} /></group>
}

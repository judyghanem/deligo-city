// Minimap: a north-up window around the walker showing the street, every business plot
// (coloured by its identity), the districts and the current target. Click a building to set it
// as the target; double-click to travel there.
import { useEffect, useRef } from 'react'
import type { CityLayout } from '../layout'
import { ROAD_HALF, WALK_EDGE, PLOT_D } from '../layout'
import { live, useCity } from '../../store/city'

const W = 220
const H = 150
const SCALE = 1.35 // px per metre

export function Minimap({ layout }: { layout: CityLayout }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const setTarget = useCity((s) => s.setTarget)
  const requestTeleport = useCity((s) => s.requestTeleport)

  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const c = ref.current; if (!c) return
      const g = c.getContext('2d')!
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const px = live.player.x
      const toX = (x: number) => W / 2 + (x - px) * SCALE
      const toY = (z: number) => H / 2 - z * SCALE
      g.clearRect(0, 0, W, H)
      g.fillStyle = 'rgba(5,8,15,.82)'; g.fillRect(0, 0, W, H)
      // road + sidewalks
      g.fillStyle = '#1a1f2d'; g.fillRect(0, toY(ROAD_HALF), W, ROAD_HALF * 2 * SCALE)
      g.fillStyle = '#242a3b'
      g.fillRect(0, toY(WALK_EDGE), W, (WALK_EDGE - ROAD_HALF) * SCALE)
      g.fillRect(0, toY(-ROAD_HALF), W, (WALK_EDGE - ROAD_HALF) * SCALE)
      for (const cx of layout.crossings) { g.fillStyle = '#1a1f2d'; g.fillRect(toX(cx - 7), 0, 14 * SCALE, H) }
      // districts
      g.font = "700 8.5px 'JetBrains Mono Variable', monospace"; g.textAlign = 'center'
      const target = useCity.getState().targetId
      const nearby = useCity.getState().nearbyId
      for (const d of layout.districts) {
        g.fillStyle = 'rgba(63,224,240,.55)'
        g.fillRect(toX(d.gateX) - 0.75, toY(WALK_EDGE) - 2, 1.5, (WALK_EDGE * 2) * SCALE + 4)
        g.fillStyle = 'rgba(201,195,180,.7)'
        g.fillText(d.zone.zone_name.toUpperCase(), toX((d.startX + d.endX) / 2), 10)
      }
      // plots
      for (const p of layout.plots) {
        const x0 = toX(p.x - p.width / 2); const w = p.width * SCALE
        const zA = p.side * WALK_EDGE; const zB = p.side * (WALK_EDGE + PLOT_D)
        const y0 = toY(Math.max(zA, zB)); const h = PLOT_D * SCALE
        if (x0 > W || x0 + w < 0) continue
        if (p.business) {
          const col = p.identity!.neon
          g.fillStyle = p.business.status === 'Active' ? col + 'cc' : col + '44'
          g.fillRect(x0 + 1, y0, w - 2, h)
          if (p.business.business_id === target || p.business.business_id === nearby) {
            g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.strokeRect(x0 + 0.5, y0 - 0.5, w - 1, h + 1)
          }
        } else {
          g.fillStyle = '#2b3245'; g.fillRect(x0 + 1, y0, w - 2, h)
        }
      }
      // target direction arrow if off-screen
      if (target != null) {
        const tp = layout.plots.find((p) => p.business?.business_id === target)
        if (tp) {
          const tx = toX(tp.entrance.x)
          if (tx < 6 || tx > W - 6) {
            g.fillStyle = '#3fe0f0'; g.beginPath()
            const ex = tx < 6 ? 8 : W - 8; const dir = tx < 6 ? -1 : 1
            g.moveTo(ex + dir * 6, H / 2); g.lineTo(ex, H / 2 - 6); g.lineTo(ex, H / 2 + 6); g.fill()
          }
        }
      }
      // player arrow (heading) + camera cone
      const cx = W / 2; const cy = toY(live.player.z)
      const yaw = live.cameraYaw
      g.fillStyle = 'rgba(63,224,240,.12)'; g.beginPath(); g.moveTo(cx, cy)
      const fwdA = Math.atan2(-Math.cos(yaw), -Math.sin(yaw)) // camera forward on map
      g.arc(cx, cy, 26, -fwdA - 0.55, -fwdA + 0.55); g.closePath(); g.fill()
      const h = live.player.heading
      const dx = Math.sin(h); const dz = Math.cos(h)
      g.save(); g.translate(cx, cy); g.rotate(Math.atan2(-dz, dx) )
      g.fillStyle = '#ffb54a'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -4); g.lineTo(-2, 0); g.lineTo(-4, 4); g.closePath(); g.fill()
      g.restore()
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [layout])

  function pick(e: React.MouseEvent, travel: boolean) {
    const rect = ref.current!.getBoundingClientRect()
    const mx = (e.clientX - rect.left); const my = (e.clientY - rect.top)
    const x = live.player.x + (mx - W / 2) / SCALE
    const z = (H / 2 - my) / SCALE
    const hit = layout.plots.find((p) => p.business && Math.abs(p.x - x) < p.width / 2 && Math.sign(z) === p.side && Math.abs(z) > WALK_EDGE - 1)
    if (hit?.business) travel ? requestTeleport(hit.business.business_id) : setTarget(hit.business.business_id)
  }

  return (
    <div className="panel overflow-hidden p-0">
      <div className="flex items-center justify-between border-b hairline px-2.5 py-1.5">
        <span className="eyebrow text-[9.5px]">Map</span>
        <span className="font-mono text-[9.5px] text-fog">click: mark · double-click: go</span>
      </div>
      <canvas ref={ref} style={{ width: W, height: H }} className="block cursor-crosshair" onClick={(e) => pick(e, false)} onDoubleClick={(e) => pick(e, true)}
        aria-label="Minimap of the district" role="img" />
    </div>
  )
}

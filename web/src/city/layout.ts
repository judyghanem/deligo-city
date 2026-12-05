// City layout generated from the database: every zone becomes a district along one boulevard,
// every business record becomes a building plot facing the street. Nothing is hard-coded per
// business, so a newly approved business automatically gets a building, a sign and a door.
import type { CityBusiness, Zone } from '../lib/types'
import { hash, identityOf, rand, type Identity } from '../lib/brand'

export const ROAD_HALF = 7          // road from z=-7 to z=7
export const WALK_EDGE = 12         // sidewalk from |z|=7 to |z|=12, building line at |z|=12
export const PLOT_W = 13            // width of one building plot
export const PLOT_D = 12            // depth of a building
export const PLAZA_LEN = 34         // the welcome square at the start
export const CROSS_LEN = 18         // intersection between districts
export const END_LEN = 22           // the closing plaza at the end

export interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Circle { x: number; z: number; r: number }

export interface Plot {
  key: string
  x: number                      // plot centre along the boulevard
  side: 1 | -1                   // +1 = north side (z > 0), -1 = south side
  zoneId: number
  business: CityBusiness | null  // null = a non-interactive neighbourhood building
  identity: Identity | null
  floors: number
  width: number
  seed: number
  entrance: { x: number; z: number }
}

export interface District {
  zone: Zone
  startX: number
  endX: number
  gateX: number
  plots: Plot[]
  businessCount: number
}

export interface CityLayout {
  districts: District[]
  plots: Plot[]
  minX: number
  maxX: number
  spawn: { x: number; z: number; heading: number }
  crossings: number[]            // x of each intersection centre
  lamps: { x: number; z: number }[]
  trees: { x: number; z: number; s: number }[]
  benches: { x: number; z: number; rot: number }[]
  bollards: { x: number; z: number }[]
  boxes: Box[]
  circles: Circle[]
  bounds: Box
}

const statusRank = { Active: 0, Pending: 1, Suspended: 2 } as const

export function buildLayout(businesses: CityBusiness[], zones: Zone[]): CityLayout {
  const districts: District[] = []
  const plots: Plot[] = []
  const crossings: number[] = []
  let x = PLAZA_LEN

  const sortedZones = [...zones].sort((a, b) => a.zone_id - b.zone_id)
  sortedZones.forEach((zone, zi) => {
    const list = businesses
      .filter((b) => b.zone_id === zone.zone_id)
      .sort((a, b) => statusRank[a.status] - statusRank[b.status] || a.business_id - b.business_id)
    const perSide = Math.max(3, Math.ceil(list.length / 2))
    const startX = x
    const dPlots: Plot[] = []
    for (let i = 0; i < perSide * 2; i++) {
      const side: 1 | -1 = i % 2 === 0 ? 1 : -1
      const idx = Math.floor(i / 2)
      // businesses take the plots nearest to the district gate first
      const b = list[i] ?? null
      const px = startX + PLOT_W * idx + PLOT_W / 2
      const seed = b ? hash(`b${b.business_id}`) : hash(`z${zone.zone_id}-${i}`)
      const r = rand(seed)
      const floors = b ? 2 + Math.floor(r() * 3) : 3 + Math.floor(r() * 4)
      const plot: Plot = {
        key: b ? `b${b.business_id}` : `f${zone.zone_id}-${i}`,
        x: px, side, zoneId: zone.zone_id, business: b,
        identity: b ? identityOf(b) : null,
        floors, width: PLOT_W - 0.6, seed,
        entrance: { x: px, z: side * (WALK_EDGE - 1.6) },
      }
      dPlots.push(plot)
      plots.push(plot)
    }
    x = startX + perSide * PLOT_W
    districts.push({ zone, startX, endX: x, gateX: startX + 0.5, plots: dPlots, businessCount: list.length })
    if (zi < sortedZones.length - 1) {
      crossings.push(x + CROSS_LEN / 2)
      x += CROSS_LEN
    }
  })
  const maxX = x + END_LEN
  const minX = 0

  // ---- street furniture along both sidewalks ----
  const lamps: CityLayout['lamps'] = []
  const trees: CityLayout['trees'] = []
  const benches: CityLayout['benches'] = []
  const bollards: CityLayout['bollards'] = []
  const inCrossing = (px: number, pad = 2) => crossings.some((c) => Math.abs(px - c) < CROSS_LEN / 2 + pad)

  for (let lx = 6; lx < maxX - 4; lx += 14) {
    if (inCrossing(lx, 1)) continue
    lamps.push({ x: lx, z: ROAD_HALF + 0.7 }, { x: lx + 7, z: -(ROAD_HALF + 0.7) })
  }
  for (let tx = 13; tx < maxX - 6; tx += 14) {
    if (inCrossing(tx, 2)) continue
    const s = 0.85 + (hash(`t${tx}`) % 100) / 300
    trees.push({ x: tx, z: ROAD_HALF + 1.5, s }, { x: tx - 7, z: -(ROAD_HALF + 1.5), s })
  }
  for (const d of districts) {
    const bx = d.startX + PLOT_W * 1.0
    benches.push({ x: bx, z: ROAD_HALF + 1.4, rot: Math.PI }, { x: bx + PLOT_W, z: -(ROAD_HALF + 1.4), rot: 0 })
  }
  for (const c of crossings) {
    for (const s of [1, -1]) for (let i = -2; i <= 2; i++) bollards.push({ x: c + i * 2.2, z: s * (WALK_EDGE + 0.4) })
  }

  // ---- collision ----
  const boxes: Box[] = []
  for (const p of plots) {
    const half = p.width / 2
    const zA = p.side * WALK_EDGE; const zB = p.side * (WALK_EDGE + PLOT_D)
    boxes.push({ minX: p.x - half, maxX: p.x + half, minZ: Math.min(zA, zB), maxZ: Math.max(zA, zB) })
  }
  // the welcome square monument and the closing landmark
  boxes.push({ minX: 14, maxX: 20, minZ: -3, maxZ: 3 })
  const circles: Circle[] = [
    ...lamps.map((l) => ({ x: l.x, z: l.z, r: 0.35 })),
    ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.9 })),
    ...benches.map((b) => ({ x: b.x, z: b.z, r: 0.95 })),
    ...bollards.map((b) => ({ x: b.x, z: b.z, r: 0.3 })),
  ]

  const bounds: Box = { minX: minX + 2, maxX: maxX - 2, minZ: -(WALK_EDGE - 0.4), maxZ: WALK_EDGE - 0.4 }
  return {
    districts, plots, minX, maxX, crossings, lamps, trees, benches, bollards, boxes, circles, bounds,
    spawn: { x: 6, z: 0, heading: Math.PI / 2 },
  }
}

/** Push a circle (the walker) out of every box and circle obstacle and keep it in bounds. */
export function collide(layout: CityLayout, x: number, z: number, r = 0.42): [number, number] {
  const b = layout.bounds
  x = Math.min(b.maxX, Math.max(b.minX, x))
  z = Math.min(b.maxZ, Math.max(b.minZ, z))
  for (const box of layout.boxes) {
    const cx = Math.max(box.minX, Math.min(x, box.maxX))
    const cz = Math.max(box.minZ, Math.min(z, box.maxZ))
    const dx = x - cx; const dz = z - cz
    const d2 = dx * dx + dz * dz
    if (d2 < r * r) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2); x = cx + (dx / d) * r; z = cz + (dz / d) * r
      } else {
        // centre inside the box: push out along the shallowest axis
        const pushes = [box.maxX - x + r, x - box.minX + r, box.maxZ - z + r, z - box.minZ + r]
        const m = Math.min(...pushes)
        if (m === pushes[0]) x = box.maxX + r; else if (m === pushes[1]) x = box.minX - r
        else if (m === pushes[2]) z = box.maxZ + r; else z = box.minZ - r
      }
    }
  }
  for (const c of layout.circles) {
    const dx = x - c.x; const dz = z - c.z
    const min = r + c.r
    const d2 = dx * dx + dz * dz
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2); x = c.x + (dx / d) * min; z = c.z + (dz / d) * min
    }
  }
  return [x, z]
}

/** Distance along a ray (from player to camera) before it hits a building box. */
export function rayBoxes(layout: CityLayout, ox: number, oz: number, dx: number, dz: number, maxT: number) {
  let best = maxT
  for (const b of layout.boxes) {
    let tmin = 0; let tmax = best
    for (const [o, d, lo, hi] of [[ox, dx, b.minX, b.maxX], [oz, dz, b.minZ, b.maxZ]] as const) {
      if (Math.abs(d) < 1e-8) { if (o < lo || o > hi) { tmin = Infinity; break } continue }
      let t1 = (lo - o) / d; let t2 = (hi - o) / d
      if (t1 > t2) [t1, t2] = [t2, t1]
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2)
      if (tmin > tmax) { tmin = Infinity; break }
    }
    if (tmin !== Infinity && tmin < best) best = tmin
  }
  return best
}

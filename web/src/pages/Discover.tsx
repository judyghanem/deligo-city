// 2D browsing: the same businesses as the city, as a searchable, filterable list.
// Signed-in customers search with Search_Platform and browse categories with Nearby_Businesses_By_Category.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCity } from '../store/city'
import { useSession } from '../store/session'
import { useCustomer } from '../store/customer'
import { api, qs } from '../lib/api'
import type { CityBusiness } from '../lib/types'
import { OverlayPage } from '../components/Overlay'
import { BusinessMark, Stars } from '../components/brand'
import { Empty, Spinner } from '../components/ui'
import { GraphicsSettings, kindOf } from '../city/hud/Hud'
import { egp, hours, rating } from '../lib/format'

type Nearby = { business_id: number; business_name: string; zone_name: string; same_zone: number; zone_avg_delivery_time: number | null; avg_rating: number | null; ratings_count: number }

function Row({ b, note }: { b: CityBusiness; note?: string }) {
  const state = b.status === 'Pending' ? 'Opening soon' : b.status === 'Suspended' ? 'Paused' : b.is_open_now ? 'Open' : 'Closed'
  return (
    <Link to={`/city/b/${b.business_id}`} className="panel-flat group flex items-center gap-4 px-4 py-3.5 transition-colors hover:border-cyan/40">
      <BusinessMark business={b} size={48} glow={false} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[15px] font-bold group-hover:text-cyan">{b.business_name}</span>
          <span className={`chip ${state === 'Open' ? 'border-mint/40 text-mint' : state === 'Opening soon' ? 'border-amber/40 text-amber' : 'border-fog/50 text-mist'}`}>{state}</span>
        </div>
        <div className="mt-0.5 truncate text-[12.5px] text-mist">{kindOf(b)} · {b.zone_name}{b.description ? ` · ${b.description}` : ''}</div>
        {note && <div className="mt-0.5 text-[11.5px] text-cyan">{note}</div>}
      </div>
      <div className="hidden shrink-0 text-right sm:block">
        <div className="flex items-center justify-end gap-1.5"><Stars value={b.avg_rating} size={10} /><span className="font-mono text-[12px] text-ivory-dim">{rating(b.avg_rating)}</span></div>
        <div className="mt-0.5 font-mono text-[11px] text-fog">{hours(b.opening_hour, b.closing_hour)} · ~{b.expected_delivery_time}m · {egp(b.delivery_fee)}</div>
      </div>
    </Link>
  )
}

export default function Discover() {
  const { businesses, zones, categories, mode3d, setMode3d } = useCity()
  const user = useSession((s) => s.user)
  const profile = useCustomer((s) => s.profile)
  const isCustomer = user?.role === 'customer'
  const [q, setQ] = useState('')
  const [type, setType] = useState<'' | 'Restaurant' | 'Pharmacy'>('')
  const [zone, setZone] = useState<number | ''>('')
  const [cuisine, setCuisine] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const [category, setCategory] = useState('')
  const [serverHits, setServerHits] = useState<{ business_id: number; priority: number }[] | null>(null)
  const [nearby, setNearby] = useState<Nearby[] | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => { if (isCustomer && profile?.active_zone_id && zone === '') setZone(profile.active_zone_id) }, [isCustomer, profile, zone])

  // customers: Search_Platform (ranked by the database); guests: name/cuisine match in the browser
  useEffect(() => {
    if (!isCustomer || !q.trim()) { setServerHits(null); return }
    const t = setTimeout(() => {
      setLoading(true)
      api.get<{ business_id: number; priority: number }[]>('/api/customer/search' + qs({ q: q.trim() }))
        .then(setServerHits).catch(() => setServerHits(null)).finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(t)
  }, [q, isCustomer])

  useEffect(() => {
    if (!category || !isCustomer) { setNearby(null); return }
    setLoading(true)
    api.get<Nearby[]>('/api/customer/nearby' + qs({ category }))
      .then(setNearby).catch(() => setNearby([])).finally(() => setLoading(false))
  }, [category, isCustomer])

  const cuisines = useMemo(() => [...new Set(businesses.flatMap((b) => [b.cuisine_type, b.pharmacy_type]).filter(Boolean) as string[])].sort(), [businesses])

  const list = useMemo(() => {
    let rows = businesses.filter((b) =>
      (!type || b.business_type === type) && (zone === '' || b.zone_id === zone) &&
      (!cuisine || b.cuisine_type === cuisine || b.pharmacy_type === cuisine) &&
      (!openOnly || (b.status === 'Active' && b.is_open_now)))
    const t = q.trim().toLowerCase()
    if (t) {
      if (serverHits) {
        const rank = new Map(serverHits.map((h, i) => [h.business_id, h.priority * 1000 + i]))
        rows = rows.filter((b) => rank.has(b.business_id)).sort((a, b) => rank.get(a.business_id)! - rank.get(b.business_id)!)
      } else {
        rows = rows.filter((b) => [b.business_name, b.cuisine_type, b.food_category, b.pharmacy_type, b.description].some((v) => v?.toLowerCase().includes(t)))
      }
    }
    return rows
  }, [businesses, type, zone, cuisine, openOnly, q, serverHits])

  return (
    <OverlayPage wide back={mode3d ? { to: '/city', label: 'Back to the street' } : { to: '/', label: 'Start' }}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">{mode3d ? 'List view' : '2D browsing'}</div>
          <h1 className="display mt-1 text-[44px] leading-none">Every door in the district</h1>
          <p className="mt-2 text-[13.5px] text-mist">{businesses.length} businesses across {zones.length} zones, straight from the DeliGo database.</p>
        </div>
        {!mode3d && <button className="btn-ghost btn-sm" onClick={() => setMode3d(true)}>Walk the 3D city instead</button>}
      </div>

      <div className="panel-flat mt-5 grid gap-3 p-3 md:grid-cols-[1fr_auto_auto_auto_auto]">
        <input className="field" placeholder={isCustomer ? 'Search businesses (ranked by DeliGo search)' : 'Search by name, cuisine or type'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search businesses" />
        <select className="field" value={type} onChange={(e) => setType(e.target.value as any)} aria-label="Type">
          <option value="">All types</option><option>Restaurant</option><option>Pharmacy</option>
        </select>
        <select className="field" value={zone} onChange={(e) => setZone(e.target.value ? Number(e.target.value) : '')} aria-label="Zone">
          <option value="">All zones</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}
        </select>
        <select className="field" value={cuisine} onChange={(e) => setCuisine(e.target.value)} aria-label="Cuisine">
          <option value="">Any cuisine</option>{cuisines.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-2 px-2 text-[13px] text-ivory-dim">
          <input type="checkbox" className="accent-cyan" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Open now
        </label>
      </div>

      {categories.length > 0 && (
        <div className="mt-4">
          <div className="eyebrow mb-2">Browse by product category {isCustomer ? '· near your active address' : ''}</div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button key={c.category} onClick={() => setCategory(category === c.category ? '' : c.category)}
                className={`rounded-xs border px-2.5 py-1 text-[12px] font-semibold ${category === c.category ? 'border-amber/60 bg-amber/[0.08] text-amber' : 'border-slate-line text-mist hover:text-ivory'}`}>
                {c.category} <span className="font-mono text-[10.5px] text-fog">{c.product_count}</span>
              </button>
            ))}
          </div>
          {category && !isCustomer && <p className="mt-2 text-[12.5px] text-mist"><Link className="btn-link" to="/" state={{ need: 'customer' }}>Sign in</Link> to see which businesses near you sell {category}.</p>}
        </div>
      )}

      {loading && <div className="mt-4 flex items-center gap-2 text-[13px] text-mist"><Spinner /> Asking the database…</div>}

      {nearby && (
        <section className="mt-5">
          <h2 className="eyebrow mb-2 text-amber">{category} near you</h2>
          {nearby.length === 0 ? <Empty title={`No business sells ${category} yet`} /> : (
            <div className="grid gap-2">
              {nearby.map((n) => {
                const b = businesses.find((x) => x.business_id === n.business_id)
                return b ? <Row key={n.business_id} b={b} note={n.same_zone ? 'In your zone' + (n.zone_avg_delivery_time ? ` · deliveries here average ${Math.round(n.zone_avg_delivery_time)} min` : '') : `In ${n.zone_name}`} /> : null
              })}
            </div>
          )}
        </section>
      )}

      <section className="mt-6">
        {nearby && <h2 className="eyebrow mb-2">All matching businesses</h2>}
        {list.length === 0 ? <Empty title="No business matches">Try another zone, cuisine or search.</Empty> : (
          <div className="grid gap-2">{list.map((b) => <Row key={b.business_id} b={b} />)}</div>
        )}
      </section>

      <div className="mt-8 max-w-xs"><div className="panel-flat"><GraphicsSettings /></div></div>
    </OverlayPage>
  )
}

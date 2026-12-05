// Browse: every restaurant and pharmacy as a searchable, filterable photo grid.
// Signed-in customers search with Search_Platform and browse categories with Nearby_Businesses_By_Category.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCity } from '../store/city'
import { useSession } from '../store/session'
import { useCustomer } from '../store/customer'
import { api, qs } from '../lib/api'
import { OverlayPage } from '../components/Overlay'
import { Empty, Spinner } from '../components/ui'
import { BusinessCard, Photo } from '../components/BusinessCard'
import { useDeliveryZone } from '../components/SiteLayout'
import { categoryPhoto } from '../lib/photos'

type Nearby = { business_id: number; business_name: string; zone_name: string; same_zone: number; zone_avg_delivery_time: number | null; avg_rating: number | null; ratings_count: number }

export default function Discover() {
  const { businesses, zones, categories } = useCity()
  const [params, setParams] = useSearchParams()
  const { zoneId } = useDeliveryZone()
  const user = useSession((s) => s.user)
  const profile = useCustomer((s) => s.profile)
  const isCustomer = user?.role === 'customer'
  const [q, setQ] = useState(params.get('q') || '')
  const [type, setType] = useState<'' | 'Restaurant' | 'Pharmacy'>((params.get('type') as any) || '')
  const [zone, setZone] = useState<number | ''>('')
  const [cuisine, setCuisine] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const [category, setCategory] = useState(params.get('category') || '')
  // keep the address bar in step, so a search can be shared or reloaded
  useEffect(() => {
    const next: Record<string, string> = {}
    if (q.trim()) next.q = q.trim(); if (type) next.type = type; if (category) next.category = category
    setParams(next, { replace: true })
  }, [q, type, category, setParams])
  useEffect(() => { setQ(params.get('q') || ''); setCategory(params.get('category') || ''); setType((params.get('type') as any) || '') }, [params.get('q'), params.get('category'), params.get('type')])
  const [serverHits, setServerHits] = useState<{ business_id: number; priority: number }[] | null>(null)
  const [nearby, setNearby] = useState<Nearby[] | null>(null)
  const [loading, setLoading] = useState(false)

  // start filtered to the delivery area once; the zone menu can still widen it to all zones
  const zoneSet = useRef(false)
  useEffect(() => { if (!zoneSet.current && zoneId) { zoneSet.current = true; setZone(zoneId) } }, [zoneId])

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
    <OverlayPage wide back={{ to: '/', label: 'Home' }}>
      <div>
        <h1 className="display text-[40px] leading-none sm:text-[44px]">{q.trim() ? `Results for “${q.trim()}”` : type === 'Pharmacy' ? 'Pharmacies' : type === 'Restaurant' ? 'Restaurants' : 'All restaurants & pharmacies'}</h1>
        <p className="mt-2 text-[13.5px] text-mist">{list.length} of {businesses.length} places across {zones.length} zones.</p>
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
          <div className="eyebrow mb-2">What are you craving? {isCustomer ? '· near your active address' : ''}</div>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
            {categories.map((c) => (
              <button key={c.category} onClick={() => setCategory(category === c.category ? '' : c.category)} className="group w-[76px] shrink-0 text-center">
                <Photo src={categoryPhoto(c.category, 160, 160)} alt="" className={`mx-auto h-16 w-16 rounded-full border-2 ${category === c.category ? 'border-cyan' : 'border-transparent group-hover:border-white/20'}`} />
                <span className={`mt-1.5 block truncate text-[11.5px] font-semibold ${category === c.category ? 'text-cyan' : 'text-ivory-dim'}`}>{c.category}</span>
              </button>
            ))}
          </div>
          {category && !isCustomer && <p className="mt-2 text-[12.5px] text-mist"><Link className="btn-link" to="/signin" state={{ need: 'customer', from: '/browse' }}>Sign in</Link> to see which businesses near you sell {category}.</p>}
        </div>
      )}

      {loading && <div className="mt-4 flex items-center gap-2 text-[13px] text-mist"><Spinner /> Asking the database…</div>}

      {nearby && (
        <section className="mt-5">
          <h2 className="eyebrow mb-2 text-amber">{category} near you</h2>
          {nearby.length === 0 ? <Empty title={`No business sells ${category} yet`} /> : (
            <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
              {nearby.map((n) => {
                const b = businesses.find((x) => x.business_id === n.business_id)
                return b ? <div key={n.business_id}><BusinessCard b={b} outsideZone={!n.same_zone} />{n.same_zone && n.zone_avg_delivery_time ? <p className="mt-0.5 text-[11.5px] text-cyan">Deliveries in your zone average {Math.round(n.zone_avg_delivery_time)} min</p> : null}</div> : null
              })}
            </div>
          )}
        </section>
      )}

      <section className="mt-6">
        {nearby && <h2 className="eyebrow mb-2">All matching businesses</h2>}
        {list.length === 0 ? <Empty title="No business matches">Try another zone, cuisine or search.</Empty> : (
          <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">{list.map((b) => <BusinessCard key={b.business_id} b={b} outsideZone={profile?.active_zone_id != null && b.zone_id !== profile.active_zone_id} />)}</div>
        )}
      </section>

    </OverlayPage>
  )
}

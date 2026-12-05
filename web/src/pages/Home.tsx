// Delivery home: hero search, categories, restaurants and pharmacies for your area,
// personal picks for signed-in customers, and the 3D city as an extra.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCity } from '../store/city'
import { useSession } from '../store/session'
import { useCustomer } from '../store/customer'
import type { Role } from '../lib/types'
import { api } from '../lib/api'
import { BusinessCard, Photo } from '../components/BusinessCard'
import { useDeliveryZone } from '../components/SiteLayout'
import { Spinner, ErrorNote } from '../components/ui'
import { CITY_PROMO_PHOTO, HERO_PHOTO, categoryPhoto, productPhoto } from '../lib/photos'
import { egp } from '../lib/format'
import type { CityBusiness } from '../lib/types'

const ROLES: { role: Role; title: string; text: string }[] = [
  { role: 'customer', title: 'Customer', text: 'Order food and pharmacy items' },
  { role: 'partner', title: 'Partner', text: 'Run your restaurant or pharmacy' },
  { role: 'rider', title: 'Rider', text: 'Deliver orders and earn' },
]

/** Start panel for guests (Milestone 3, 3.1c): Log in and Register for each user type; admins only log in. */
function StartPanel() {
  return (
    <div className="panel w-full p-5 lg:max-w-[400px]">
      <div className="eyebrow">Welcome to DeliGo</div>
      <h2 className="mt-1 text-[20px] font-extrabold tracking-tight">Log in or register</h2>
      <ul className="mt-4 space-y-2">
        {ROLES.map((r) => (
          <li key={r.role} className="flex items-center gap-3 rounded-sm border border-white/[0.06] bg-night-950/50 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-bold">{r.title}</div>
              <div className="truncate text-[12px] text-mist">{r.text}</div>
            </div>
            <Link to="/signin" state={{ need: r.role, mode: 'login' }} className="btn-primary btn-sm">Log in</Link>
            <Link to="/signin" state={{ need: r.role, mode: 'register' }} className="btn-ghost btn-sm">Register</Link>
          </li>
        ))}
        <li className="flex items-center gap-3 rounded-sm border border-white/[0.06] bg-night-950/50 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold">Admin</div>
            <div className="truncate text-[12px] text-mist">Platform staff only</div>
          </div>
          <Link to="/signin" state={{ need: 'admin', mode: 'login' }} className="btn-primary btn-sm">Log in</Link>
        </li>
      </ul>
      <p className="mt-3 text-[12px] text-fog">Or just browse the restaurants below as a guest.</p>
    </div>
  )
}

/** Customer home header (Milestone 3, 3.5a): my name, my active address and my wallet balance. */
function WelcomeBar() {
  const profile = useCustomer((s) => s.profile)
  if (!profile) return null
  const h = new Date().getHours()
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <div className="panel mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="eyebrow">Your home</div>
        <div className="mt-0.5 text-[20px] font-extrabold tracking-tight">{hello}, {profile.customer_name}</div>
      </div>
      <Link to="/account" className="min-w-0 hover:text-cyan">
        <div className="text-[11px] uppercase tracking-wider text-fog">Delivering to</div>
        <div className="max-w-[280px] truncate text-[14px] font-semibold">{profile.active_address ? `${profile.active_zone} · ${profile.active_address}` : 'No active address yet: add one'}</div>
      </Link>
      <Link to="/account" className="hover:text-cyan">
        <div className="text-[11px] uppercase tracking-wider text-fog">Wallet balance</div>
        <div className="font-mono text-[16px] font-bold text-gold">{egp(profile.wallet_balance)}</div>
      </Link>
    </div>
  )
}

interface Picks { recommended: { product_id: number; product_name: string; business_name: string; category: string; final_price: number }[] }

function Section({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-extrabold tracking-tight">{title}</h2>
          {sub && <p className="mt-0.5 text-[13px] text-mist">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Grid({ list, zoneId }: { list: CityBusiness[]; zoneId: number | null }) {
  return (
    <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((b) => <BusinessCard key={b.business_id} b={b} outsideZone={zoneId != null && b.zone_id !== zoneId} />)}
    </div>
  )
}

export default function Home() {
  const { businesses, categories, status, error, load } = useCity()
  const user = useSession((s) => s.user)
  const { zoneId, zone } = useDeliveryZone()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [picks, setPicks] = useState<Picks | null>(null)

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (user?.role !== 'customer') { setPicks(null); return }
    api.get<Picks>('/api/customer/home').then(setPicks).catch(() => setPicks(null))
  }, [user])

  const { open, restaurants, pharmacies, soon } = useMemo(() => {
    const live = businesses.filter((b) => b.status === 'Active')
    const inZone = (b: CityBusiness) => zoneId == null || b.zone_id === zoneId
    const byRank = (a: CityBusiness, b: CityBusiness) => Number(b.is_open_now) - Number(a.is_open_now) || (b.avg_rating ?? 0) - (a.avg_rating ?? 0)
    return {
      open: live.filter((b) => inZone(b) && b.is_open_now).sort(byRank),
      restaurants: live.filter((b) => b.business_type === 'Restaurant').sort((a, b) => Number(inZone(b)) - Number(inZone(a)) || byRank(a, b)),
      pharmacies: live.filter((b) => b.business_type === 'Pharmacy').sort((a, b) => Number(inZone(b)) - Number(inZone(a)) || byRank(a, b)),
      soon: businesses.filter((b) => b.status === 'Pending'),
    }
  }, [businesses, zoneId])

  function search(e: FormEvent) { e.preventDefault(); navigate(`/browse${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }

  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden">
        <img src={HERO_PHOTO(1800)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-night-950 via-night-950/80 to-night-950/30" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-night-900 to-transparent" />
        <div className="relative mx-auto max-w-[1240px] px-4 py-10 sm:px-6 sm:py-16">
          {user?.role === 'customer' && <WelcomeBar />}
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-[620px]">
            <div className="eyebrow text-amber">Food · Pharmacy · Delivered tonight</div>
            <h1 className="display mt-3 text-[clamp(40px,6vw,70px)] leading-[0.95]">Hungry? Cairo’s kitchens are <span className="italic text-cyan">still open.</span></h1>
            <p className="mt-4 text-[15.5px] leading-relaxed text-ivory-dim">
              Order from restaurants and pharmacies {zone ? <>in <b className="text-ivory">{zone.zone_name}</b></> : 'near you'} and follow every delivery from the kitchen to your door.
            </p>
            <form onSubmit={search} className="mt-7 flex max-w-[560px] gap-2 rounded-full border border-slate-line bg-night-950/80 p-1.5 backdrop-blur">
              <input className="min-w-0 flex-1 bg-transparent px-4 text-[15px] outline-none placeholder:text-fog" placeholder="Koshary, pizza, sushi, Panadol…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search restaurants and dishes" />
              <button className="btn-primary rounded-full px-5">Find food</button>
            </form>
          </div>
          {!user && <StartPanel />}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        {status === 'error' && <div className="mt-6"><ErrorNote message={error || 'Could not load restaurants.'} onRetry={() => load(true)} /></div>}
        {status !== 'ready' && status !== 'error' && <div className="mt-10 flex items-center gap-2 text-mist"><Spinner /> Loading restaurants…</div>}

        {/* categories */}
        {categories.length > 0 && (
          <Section title="What are you craving?">
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {categories.map((c) => (
                <Link key={c.category} to={`/browse?category=${encodeURIComponent(c.category)}`} className="group w-[104px] shrink-0 text-center">
                  <Photo src={categoryPhoto(c.category, 220, 220)} alt={c.category} className="mx-auto h-[88px] w-[88px] rounded-full border-2 border-transparent transition-colors group-hover:border-cyan" />
                  <div className="mt-2 truncate text-[13px] font-semibold group-hover:text-cyan">{c.category}</div>
                  <div className="text-[11px] text-fog">{c.product_count} items</div>
                </Link>
              ))}
            </div>
          </Section>
        )}

        {picks && picks.recommended.length > 0 && (
          <Section title="Picked for you" sub="Based on what you and people like you order">
            <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2">
              {picks.recommended.map((r) => {
                const b = businesses.find((x) => x.business_name === r.business_name)
                return (
                  <Link key={r.product_id} to={b ? `/b/${b.business_id}` : '/browse'} className="group w-[220px] shrink-0">
                    <Photo src={productPhoto(r, 440, 300)} alt={r.product_name} className="aspect-[22/15] rounded-md border border-white/[0.06]" />
                    <div className="mt-2 flex justify-between gap-2">
                      <span className="truncate text-[14px] font-semibold group-hover:text-cyan">{r.product_name}</span>
                      <span className="price text-[13px]">{egp(r.final_price)}</span>
                    </div>
                    <div className="truncate text-[12px] text-mist">{r.business_name}</div>
                  </Link>
                )
              })}
            </div>
          </Section>
        )}

        {open.length > 0 && (
          <Section title={zone ? `Open now in ${zone.zone_name}` : 'Open now'} sub="Ready to cook and deliver right now"
            action={<Link to="/browse" className="btn-link">See all</Link>}>
            <Grid list={open.slice(0, 6)} zoneId={zoneId} />
          </Section>
        )}

        <Section title="Restaurants" sub={zone ? `Those delivering to ${zone.zone_name} come first` : 'Choose your area to see who delivers to you'}
          action={<Link to="/browse?type=Restaurant" className="btn-link">See all</Link>}>
          <Grid list={restaurants} zoneId={zoneId} />
        </Section>

        {pharmacies.length > 0 && (
          <Section title="Pharmacies" sub="Medicines and personal care, delivered" action={<Link to="/browse?type=Pharmacy" className="btn-link">See all</Link>}>
            <Grid list={pharmacies} zoneId={zoneId} />
          </Section>
        )}

        {/* 3D city promo */}
        <section className="relative mt-14 overflow-hidden rounded-md border border-cyan/20">
          <img src={CITY_PROMO_PHOTO(1400)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-night-950 via-night-950/85 to-night-950/40" />
          <div className="relative flex flex-wrap items-center justify-between gap-6 p-7 sm:p-10">
            <div className="max-w-xl">
              <div className="eyebrow text-cyan">Something different</div>
              <h2 className="display mt-2 text-[38px] leading-tight">Walk the city in 3D</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-ivory-dim">Stroll a neon-lit street where every storefront is a real DeliGo restaurant. Walk up to a door, step inside and order, just like here.</p>
            </div>
            <Link to="/city" className="btn-primary px-5 py-3 text-[14px]">Enter the 3D city →</Link>
          </div>
        </section>

        {soon.length > 0 && (
          <Section title="Opening soon" sub="New partners waiting for approval">
            <div className="flex flex-wrap gap-2">
              {soon.map((b) => <Link key={b.business_id} to={`/b/${b.business_id}`} className="rounded-full border border-slate-line px-3 py-1.5 text-[13px] text-ivory-dim hover:border-amber/50">{b.business_name} <span className="text-fog">· {b.zone_name}</span></Link>)}
            </div>
          </Section>
        )}
      </div>
    </>
  )
}

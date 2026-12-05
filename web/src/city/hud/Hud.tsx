// Heads-up display over the 3D city: top bar (search, profile, cart, menu), proximity card,
// district banner, first-visit tutorial, touch controls and graphics settings.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { CityLayout } from '../layout'
import { input } from '../input'
import { live, useCity, type Quality } from '../../store/city'
import { useSession } from '../../store/session'
import { useCustomer, cartCount } from '../../store/customer'
import { BusinessMark, Stars, Wordmark } from '../../components/brand'
import { ARCHETYPE_LABEL, archetypeOf } from '../../lib/brand'
import { egp, hours, rating } from '../../lib/format'
import type { CityBusiness } from '../../lib/types'

export const kindOf = (b: CityBusiness) =>
  b.business_type === 'Pharmacy' ? (b.pharmacy_type || 'Pharmacy') : [b.cuisine_type, b.food_category].filter(Boolean).join(' · ')

// ---------------- Search ----------------
export function CitySearch({ onPick, className = '' }: { onPick: (b: CityBusiness) => void; className?: string }) {
  const businesses = useCity((s) => s.businesses)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    return businesses
      .filter((b) => [b.business_name, b.cuisine_type, b.food_category, b.pharmacy_type, b.zone_name, b.business_type]
        .some((v) => v?.toLowerCase().includes(t)))
      .sort((a, b) => Number(b.business_name.toLowerCase().startsWith(t)) - Number(a.business_name.toLowerCase().startsWith(t)))
      .slice(0, 7)
  }, [q, businesses])

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [])

  const pick = (b: CityBusiness) => { onPick(b); setQ(''); setOpen(false); (document.activeElement as HTMLElement)?.blur() }

  return (
    <div ref={box} className={`relative ${className}`}>
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden>
        <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="m13.2 13.2 3.6 3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input
        className="field h-10 bg-night-950/70 pl-9 backdrop-blur-md"
        placeholder="Find a restaurant, cuisine or pharmacy"
        value={q} aria-label="Search the city"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0) }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
          if (e.key === 'Enter' && results[active]) pick(results[active])
          if (e.key === 'Escape') { setOpen(false); (e.target as HTMLElement).blur() }
        }}
      />
      {open && q.trim() && (
        <div className="panel absolute left-0 right-0 top-12 z-30 overflow-hidden p-1 anim-fade-in">
          {results.length === 0 && <div className="px-3 py-3 text-[13px] text-mist">Nothing in the city matches “{q}”.</div>}
          {results.map((b, i) => (
            <button key={b.business_id} onMouseEnter={() => setActive(i)} onClick={() => pick(b)}
              className={`flex w-full items-center gap-3 rounded-xs px-2.5 py-2 text-left ${i === active ? 'bg-white/[0.06]' : ''}`}>
              <BusinessMark business={b} size={30} glow={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-semibold">{b.business_name}</span>
                <span className="block truncate text-[11.5px] text-mist">{kindOf(b)} · {b.zone_name}</span>
              </span>
              <span className="font-mono text-[10.5px] text-cyan">GO ↵</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------- Top bar ----------------
export function TopBar({ onPick }: { onPick: (b: CityBusiness) => void }) {
  const user = useSession((s) => s.user)
  const logout = useSession((s) => s.logout)
  const { profile, cart, setCartOpen } = useCustomer()
  const resetCustomer = useCustomer((s) => s.reset)
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const count = cartCount(cart)
  const isCustomer = user?.role === 'customer'

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start gap-3 p-3 sm:p-4">
      <Link to="/" className="pointer-events-auto panel flex h-10 shrink-0 items-center px-3" aria-label="DeliGo start page">
        <Wordmark compact />
      </Link>
      <CitySearch onPick={onPick} className="pointer-events-auto w-full max-w-[420px]" />
      <div className="flex-1" />
      {isCustomer && profile && (
        <Link to="/city/account" className="pointer-events-auto panel hidden h-10 items-center gap-3 px-3 md:flex" title="Your account">
          <span className="text-left leading-tight">
            <span className="block text-[12.5px] font-semibold">{profile.customer_name}</span>
            <span className="block max-w-[200px] truncate text-[10.5px] text-mist">
              {profile.active_address ? <>Delivering to <span className="text-cyan">{profile.active_zone}</span> · {profile.active_address}</> : 'No delivery address yet'}
            </span>
          </span>
          <span className="h-6 w-px bg-slate-line" />
          <span className="text-right leading-tight">
            <span className="block font-mono text-[12px] text-gold">{egp(profile.wallet_balance)}</span>
            <span className="block text-[10px] text-fog">wallet</span>
          </span>
        </Link>
      )}
      {isCustomer && (
        <button className="pointer-events-auto panel relative flex h-10 items-center gap-2 px-3 hover:border-cyan/50" onClick={() => setCartOpen(true)} aria-label={`Open cart, ${count} items`}>
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-ivory" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <path d="M5 8h14l-1.2 11.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z" /><path d="M9 10V6.5a3 3 0 0 1 6 0V10" />
          </svg>
          <span className="text-[12.5px] font-semibold">Bag</span>
          {count > 0 && <span className="rounded-xs bg-cyan px-1.5 font-mono text-[11px] font-bold text-night-950">{count}</span>}
        </button>
      )}
      {!user && (
        <button className="pointer-events-auto btn-primary h-10" onClick={() => navigate('/', { state: { need: 'customer' } })}><span className="sm:hidden">Sign in</span><span className="hidden sm:inline">Sign in to order</span></button>
      )}
      <div className="pointer-events-auto relative">
        <button className="panel flex h-10 w-10 items-center justify-center hover:border-cyan/50" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>
          <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.6" /></svg>
        </button>
        {menu && (
          <div className="panel absolute right-0 top-12 z-30 w-60 p-1.5 anim-fade-in" onMouseLeave={() => setMenu(false)}>
            {isCustomer && (
              <>
                <MenuLink to="/city/orders" onClick={() => setMenu(false)}>My orders</MenuLink>
                <MenuLink to="/city/account" onClick={() => setMenu(false)}>Account, addresses &amp; cards</MenuLink>
              </>
            )}
            <MenuLink to="/city/discover" onClick={() => setMenu(false)}>Browse as a list</MenuLink>
            <GraphicsSettings />
            <div className="my-1 h-px bg-slate-line/60" />
            {user ? (
              <button className="w-full rounded-xs px-3 py-2 text-left text-[13px] text-coral hover:bg-white/[0.05]"
                onClick={() => { logout(); resetCustomer(); setMenu(false); navigate('/') }}>Sign out</button>
            ) : (
              <MenuLink to="/" onClick={() => setMenu(false)}>Sign in or create an account</MenuLink>
            )}
          </div>
        )}
      </div>
    </header>
  )
}

function MenuLink({ to, children, onClick }: { to: string; children: React.ReactNode; onClick: () => void }) {
  return <Link to={to} onClick={onClick} className="block rounded-xs px-3 py-2 text-[13px] text-ivory-dim hover:bg-white/[0.05] hover:text-ivory">{children}</Link>
}

export function GraphicsSettings() {
  const { quality, setQuality, mode3d, setMode3d } = useCity()
  return (
    <div className="px-3 py-2">
      <div className="eyebrow mb-1.5 text-[9.5px]">Graphics</div>
      <div className="flex gap-1">
        {(['high', 'medium', 'low'] as Quality[]).map((q) => (
          <button key={q} onClick={() => setQuality(q)}
            className={`flex-1 rounded-xs border px-2 py-1 text-[11.5px] font-semibold capitalize ${quality === q ? 'border-cyan/60 text-cyan' : 'border-slate-line text-mist hover:text-ivory'}`}>{q}</button>
        ))}
      </div>
      <button onClick={() => setMode3d(!mode3d)} className="mt-2 w-full rounded-xs border border-slate-line px-2 py-1.5 text-[11.5px] font-semibold text-ivory-dim hover:text-ivory">
        {mode3d ? 'Switch to 2D browsing' : 'Switch to the 3D city'}
      </button>
    </div>
  )
}

// ---------------- Proximity card ----------------
export function ProximityCard({ onEnter }: { onEnter: (id: number) => void }) {
  const nearbyId = useCity((s) => s.nearbyId)
  const businesses = useCity((s) => s.businesses)
  const profile = useCustomer((s) => s.profile)
  const b = businesses.find((x) => x.business_id === nearbyId)
  if (!b) return null
  const outside = profile?.active_zone_id != null && profile.active_zone_id !== b.zone_id
  const state = b.status !== 'Active' ? (b.status === 'Pending' ? 'Opening soon' : 'Temporarily closed')
    : b.is_open_now ? 'Open now' : 'Closed now'
  const stateColor = b.status === 'Active' && b.is_open_now ? 'text-mint' : b.status === 'Pending' ? 'text-amber' : 'text-coral'
  return (
    <div key={b.business_id} className="pointer-events-auto panel absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-20 w-[min(460px,calc(100vw-1.5rem))] -translate-x-1/2 p-4 anim-fade-up"
      role="dialog" aria-label={`${b.business_name} nearby`}>
      <div className="flex gap-3.5">
        <BusinessMark business={b} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <h3 className="display truncate text-[24px] leading-none">{b.business_name}</h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-mist">
            <span className="eyebrow text-[9.5px] text-gold">{ARCHETYPE_LABEL[archetypeOf(b)]}</span>
            <span>{kindOf(b)}</span>
            <span className="inline-flex items-center gap-1"><Stars value={b.avg_rating} size={10} /><span className="font-mono text-[11px] text-ivory-dim">{rating(b.avg_rating)}</span>{b.ratings_count > 0 && <span className="text-fog">({b.ratings_count})</span>}</span>
          </div>
        </div>
      </div>
      {b.description && <p className="mt-3 line-clamp-2 text-[13px] leading-snug text-ivory-dim">{b.description}</p>}
      <div className="mt-3 grid grid-cols-3 gap-2 border-t hairline pt-3 text-[11.5px]">
        <div><div className="text-fog">Status</div><div className={`font-semibold ${stateColor}`}>{state}</div></div>
        <div><div className="text-fog">Hours</div><div className="font-mono text-ivory-dim">{hours(b.opening_hour, b.closing_hour)}</div></div>
        <div><div className="text-fog">Delivery</div><div className="font-mono text-ivory-dim">~{b.expected_delivery_time} min · {egp(b.delivery_fee)}</div></div>
      </div>
      {outside && <div className="mt-2.5 text-[11.5px] text-amber">Delivers in {b.zone_name} only; your active address is in {profile?.active_zone}.</div>}
      <div className="mt-3.5 flex items-center gap-2">
        <button className="btn-primary flex-1" onClick={() => onEnter(b.business_id)}>
          Step inside
          <kbd className="ml-1 rounded-xs border border-night-950/30 px-1.5 font-mono text-[10.5px]">E</kbd>
        </button>
      </div>
    </div>
  )
}

// ---------------- District banner ----------------
export function DistrictBanner({ layout }: { layout: CityLayout }) {
  const profile = useCustomer((s) => s.profile)
  const [zoneId, setZoneId] = useState<number | null>(null)
  const [show, setShow] = useState(false)
  useEffect(() => {
    const id = setInterval(() => {
      const d = layout.districts.find((x) => live.player.x >= x.startX && live.player.x < x.endX)
      const z = d?.zone.zone_id ?? null
      setZoneId((prev) => { if (prev !== z && z != null) { setShow(true); setTimeout(() => setShow(false), 3200) } return z })
    }, 400)
    return () => clearInterval(id)
  }, [layout])
  const d = layout.districts.find((x) => x.zone.zone_id === zoneId)
  if (!d || !show) return null
  const mine = profile?.active_zone_id === d.zone.zone_id
  return (
    <div className="pointer-events-none absolute left-1/2 top-20 z-10 -translate-x-1/2 text-center anim-fade-in">
      <div className="eyebrow text-[10px]">{mine ? 'Your district · we deliver here' : 'District'}</div>
      <div className="display neon-text-cyan mt-1 text-[44px] leading-none">{d.zone.zone_name}</div>
      <div className="mt-1 font-mono text-[11px] text-mist">{d.businessCount} {d.businessCount === 1 ? 'business' : 'businesses'} · delivery {egp(d.zone.delivery_fee)}</div>
    </div>
  )
}

// ---------------- Tutorial ----------------
const TUTORIAL_KEY = 'deligo.tutorial.v1'
export function Tutorial({ touch }: { touch: boolean }) {
  const [open, setOpen] = useState(() => !localStorage.getItem(TUTORIAL_KEY))
  if (!open) return null
  const done = () => { localStorage.setItem(TUTORIAL_KEY, '1'); setOpen(false) }
  const steps = touch
    ? [['Left thumb', 'Drag the joystick to walk'], ['Right side', 'Drag to look around, pinch to zoom'], ['Enter', 'Tap “Step inside” near a glowing door']]
    : [['W A S D', 'Walk · hold Shift to run'], ['Mouse drag', 'Look around · wheel to zoom'], ['E', 'Step inside when a door glows']]
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-night-950/55 p-4 backdrop-blur-[2px] anim-fade-in">
      <div className="panel w-full max-w-md p-6 anim-fade-up">
        <div className="eyebrow">Welcome to the night district</div>
        <h2 className="display mt-2 text-[34px] leading-[1.05]">Walk the street. <em className="text-cyan">Step inside.</em> Order.</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-mist">Every building here is a real restaurant or pharmacy on DeliGo. Districts are delivery zones; the cyan gates mark the one that delivers to you.</p>
        <ul className="mt-5 space-y-2.5">
          {steps.map(([k, v]) => (
            <li key={k} className="flex items-center gap-3">
              <kbd className="min-w-[92px] rounded-xs border border-slate-line bg-night-950/70 px-2 py-1 text-center font-mono text-[11.5px] text-cyan">{k}</kbd>
              <span className="text-[13.5px] text-ivory-dim">{v}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] text-fog">The search bar and the map can take you straight to any business.</p>
        <button className="btn-primary mt-6 w-full" onClick={done} autoFocus>Start exploring</button>
      </div>
    </div>
  )
}

// ---------------- Touch controls ----------------
export function useTouch() {
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const m = window.matchMedia('(pointer: coarse)')
    const f = () => setTouch(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return touch
}

export function Joystick() {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const R = 46
  const move = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    let dx = e.clientX - (r.left + r.width / 2); let dy = e.clientY - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R }
    setKnob({ x: dx, y: dy })
    input.joy.x = dx / R; input.joy.y = -dy / R; input.joy.active = true
  }
  const end = () => { setKnob({ x: 0, y: 0 }); input.joy.x = 0; input.joy.y = 0; input.joy.active = false }
  return (
    <div ref={base}
      className="pointer-events-auto absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-6 z-20 h-[124px] w-[124px] touch-none rounded-full border border-cyan/30 bg-night-950/45 backdrop-blur-md"
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={(e) => { if (input.joy.active) move(e) }}
      onPointerUp={end} onPointerCancel={end}
      aria-label="Movement joystick" role="slider" aria-valuenow={0}>
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full border border-cyan/60 bg-cyan/20 shadow-[0_0_18px_rgba(63,224,240,.45)]"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  )
}

export function SprintButton() {
  const set = (v: boolean) => { if (v) input.keys.add('shift'); else input.keys.delete('shift') }
  return (
    <button className="pointer-events-auto absolute bottom-[calc(2.2rem+env(safe-area-inset-bottom))] right-6 z-20 h-16 w-16 touch-none rounded-full border border-amber/40 bg-night-950/50 font-mono text-[10.5px] font-bold text-amber backdrop-blur-md active:bg-amber/20"
      onPointerDown={() => set(true)} onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onPointerLeave={() => set(false)}>
      RUN
    </button>
  )
}

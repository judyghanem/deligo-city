// The delivery website frame: sticky header (area, search, 3D city, orders, bag, account),
// page content and footer. Used by every customer-facing page except the 3D city itself.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../store/session'
import { useCustomer, cartCount } from '../store/customer'
import { useCity } from '../store/city'
import { Wordmark } from './brand'
import { CartDrawer } from './CartDrawer'
import { PHOTO_CREDIT } from '../lib/photos'

/** The zone the site is "delivering to": the customer's active address, or the guest's choice. */
export function useDeliveryZone() {
  const user = useSession((s) => s.user)
  const profile = useCustomer((s) => s.profile)
  const { guestZoneId, zones } = useCity()
  const zoneId = user?.role === 'customer' ? profile?.active_zone_id ?? null : guestZoneId
  return { zoneId, zone: zones.find((z) => z.zone_id === zoneId) || null, isCustomer: user?.role === 'customer' }
}

function AreaPicker() {
  const { zones, setGuestZone } = useCity()
  const profile = useCustomer((s) => s.profile)
  const { zoneId, isCustomer } = useDeliveryZone()
  if (isCustomer) {
    return (
      <Link to="/account" className="group flex min-w-0 items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-white/[0.04]" title="Change your delivery address">
        <PinIcon />
        <span className="min-w-0 leading-tight">
          <span className="block text-[10.5px] text-fog">Delivering to</span>
          <span className="block max-w-[180px] truncate text-[13px] font-semibold text-ivory group-hover:text-cyan">
            {profile?.active_address ? `${profile.active_zone} · ${profile.active_address}` : 'Add an address'}
          </span>
        </span>
      </Link>
    )
  }
  return (
    <label className="flex items-center gap-2 rounded-sm px-2 py-1.5">
      <PinIcon />
      <span className="leading-tight">
        <span className="block text-[10.5px] text-fog">Delivering to</span>
        <select className="-ml-1 bg-transparent pr-1 text-[13px] font-semibold text-ivory outline-none" value={zoneId ?? ''}
          onChange={(e) => setGuestZone(e.target.value ? Number(e.target.value) : null)} aria-label="Your area">
          <option value="" className="bg-night-900">Choose your area</option>
          {zones.map((z) => <option key={z.zone_id} value={z.zone_id} className="bg-night-900">{z.zone_name}</option>)}
        </select>
      </span>
    </label>
  )
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-coral" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.4" />
    </svg>
  )
}

function HeaderSearch() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const location = useLocation()
  const [q, setQ] = useState('')
  useEffect(() => { if (location.pathname === '/browse') setQ(params.get('q') || '') }, [location.pathname, params])
  function submit(e: FormEvent) { e.preventDefault(); navigate(`/browse${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }
  return (
    <form onSubmit={submit} className="relative w-full" role="search">
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden>
        <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="m13.2 13.2 3.6 3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input className="field h-10 rounded-full bg-night-950/70 pl-9" placeholder="Search restaurants, cuisines, pharmacies" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
    </form>
  )
}

function AccountMenu() {
  const user = useSession((s) => s.user)
  const logout = useSession((s) => s.logout)
  const reset = useCustomer((s) => s.reset)
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  if (!user) return <Link to="/signin" state={{ need: 'customer', from: location.pathname }} className="btn-primary h-10 rounded-full px-4">Sign in</Link>
  return (
    <div className="relative">
      <button className="flex h-10 items-center gap-2 rounded-full border border-slate-line bg-night-950/60 pl-1.5 pr-3 hover:border-slate-soft" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-violet to-cyan-deep text-[12px] font-bold text-night-950">{user.name.charAt(0)}</span>
        <span className="hidden text-[13px] font-semibold sm:inline">{user.name.split(' ')[0]}</span>
      </button>
      {open && (
        <div className="panel absolute right-0 top-12 z-50 w-56 p-1.5 anim-fade-in" onMouseLeave={() => setOpen(false)}>
          {[['/orders', 'My orders'], ['/account', 'Account & addresses'], ['/account?tab=favorites', 'Favourites']].map(([to, label]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} className="block rounded-xs px-3 py-2 text-[13px] text-ivory-dim hover:bg-white/[0.05] hover:text-ivory">{label}</Link>
          ))}
          <div className="my-1 h-px bg-slate-line/60" />
          <button className="w-full rounded-xs px-3 py-2 text-left text-[13px] text-coral hover:bg-white/[0.05]" onClick={() => { logout(); reset(); setOpen(false); navigate('/') }}>Sign out</button>
        </div>
      )}
    </div>
  )
}

export function SiteHeader() {
  const user = useSession((s) => s.user)
  const { cart, setCartOpen } = useCustomer()
  const count = cartCount(cart)
  return (
    <header className="sticky top-0 z-40 border-b hairline bg-night-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 px-4 sm:px-6">
        <Link to="/" aria-label="DeliGo home" className="shrink-0"><Wordmark /></Link>
        <div className="hidden md:block"><AreaPicker /></div>
        <div className="mx-auto hidden w-full max-w-[440px] sm:block"><HeaderSearch /></div>
        <div className="ml-auto flex items-center gap-2 sm:ml-0">
          <NavLink to="/city" className="hidden h-10 items-center gap-2 rounded-full border border-cyan/35 px-3.5 text-[12.5px] font-semibold text-cyan transition-colors hover:bg-cyan/[0.08] lg:inline-flex" title="Walk the city in 3D">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden><path d="M3 21V9l5-3v15M8 21V4l7 3v14M15 21V10l6-2v13M2 21h20" /></svg>
            3D city
          </NavLink>
          {user?.role === 'customer' && (
            <button className="relative flex h-10 items-center gap-2 rounded-full bg-cyan px-3.5 text-[13px] font-bold text-night-950 hover:brightness-110" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${count} items`}>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden><path d="M5 8h14l-1.2 11.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z" /><path d="M9 10V6.5a3 3 0 0 1 6 0V10" /></svg>
              <span className="font-mono">{count}</span>
            </button>
          )}
          <AccountMenu />
        </div>
      </div>
      <div className="flex items-center gap-2 border-t hairline px-4 py-2 sm:hidden">
        <HeaderSearch />
        <Link to="/city" className="shrink-0 rounded-full border border-cyan/35 px-3 py-2 text-[12px] font-semibold text-cyan">3D</Link>
      </div>
      <div className="border-t hairline px-2 md:hidden"><AreaPicker /></div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t hairline">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-[12px] text-fog sm:px-6">
        <div className="flex items-center gap-3"><Wordmark compact /><span>Databases I · Milestone 3 · Team 118</span></div>
        <div className="flex flex-wrap gap-4">
          <Link to="/browse" className="hover:text-ivory">All restaurants</Link>
          <Link to="/city" className="hover:text-ivory">Walk the 3D city</Link>
          <Link to="/signin" state={{ need: 'partner' }} className="hover:text-ivory">Partner with DeliGo</Link>
          <Link to="/signin" state={{ need: 'rider' }} className="hover:text-ivory">Ride with DeliGo</Link>
        </div>
        <div>{PHOTO_CREDIT}</div>
      </div>
    </footer>
  )
}

export default function SiteLayout() {
  const user = useSession((s) => s.user)
  const refresh = useCustomer((s) => s.refresh)
  const location = useLocation()
  useEffect(() => { if (user?.role === 'customer') refresh() }, [user, refresh])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  return (
    <div className="flex min-h-full flex-col bg-night-900">
      <SiteHeader />
      <main className="flex-1"><Outlet /></main>
      <SiteFooter />
      {user?.role === 'customer' && <CartDrawer />}
    </div>
  )
}

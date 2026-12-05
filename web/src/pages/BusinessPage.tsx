// Inside a business: details (h_BusinessDetails), menu (t_BusinessMenu), reviews and ordering.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import type { BusinessDetails, MenuItem } from '../lib/types'
import { useSession } from '../store/session'
import { useCustomer } from '../store/customer'
import { toast } from '../store/toast'
import { OverlayPage } from '../components/Overlay'
import { BusinessMark, Stars } from '../components/brand'
import { QtyStepper } from '../components/CartDrawer'
import { Empty, ErrorNote, Modal, Spinner, useLoad } from '../components/ui'
import { ARCHETYPE_LABEL, archetypeOf, identityOf, signFont, type Identity } from '../lib/brand'
import { date, egp, hours, rating } from '../lib/format'

function Cover({ b, id }: { b: BusinessDetails; id: Identity }) {
  const lit = b.status === 'Active'
  return (
    <div className="relative h-[220px] overflow-hidden rounded-md border border-white/[0.06] sm:h-[260px]"
      style={{ background: `linear-gradient(180deg, rgba(5,8,15,.72), rgba(5,8,15,.45) 55%, rgba(5,8,15,.9)), linear-gradient(180deg, ${id.facade2} 0%, ${id.facade} 62%, #05080f 100%)` }}>
      {/* window grid */}
      <div className="absolute inset-x-0 top-0 h-[46%] opacity-70"
        style={{
          backgroundImage: `linear-gradient(90deg, transparent 0 18%, ${id.glass}55 18% 30%, transparent 30% 44%, ${id.glass}33 44% 56%, transparent 56% 70%, ${id.glass}55 70% 82%, transparent 82%)`,
          backgroundSize: '220px 100%', maskImage: 'linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)',
        }} />
      {/* awning stripe */}
      <div className="absolute inset-x-0 top-[50%] h-3" style={{ background: `repeating-linear-gradient(90deg, ${id.accent} 0 26px, ${id.trim} 26px 52px)`, opacity: 0.85 }} />
      {/* neon sign */}
      <div className="absolute inset-x-0 top-[16%] text-center">
        <div className={`inline-block px-5 ${lit ? 'anim-flicker' : ''}`}
          style={{
            font: signFont(id.font, 54), color: lit ? id.neon : '#5d6884', letterSpacing: id.font === 'sans' ? '-0.02em' : '0',
            textShadow: lit ? `0 0 6px ${id.neon}, 0 0 22px ${id.neon}aa, 0 0 48px ${id.neon}66` : 'none',
          }}>
          {b.business_name}
        </div>
        <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.3em]" style={{ color: lit ? id.accent : '#5d6884' }}>{id.tagline}</div>
      </div>
      {/* lit storefront */}
      <div className="absolute inset-x-[12%] bottom-0 h-[34%] rounded-t-sm"
        style={{ background: lit ? `linear-gradient(180deg, ${id.glass}66, ${id.neon}22)` : 'linear-gradient(180deg,#151e38,#0a1022)', boxShadow: lit ? `0 0 60px ${id.neon}33` : 'none' }} />
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-night-950 to-transparent" />
      <div className="absolute bottom-4 left-4"><BusinessMark business={b} size={58} /></div>
    </div>
  )
}

function ItemDialog({ item, b, onClose }: { item: MenuItem | null; b: BusinessDetails; onClose: () => void }) {
  const user = useSession((s) => s.user)
  const { add, busy } = useCustomer()
  const navigate = useNavigate()
  const [qty, setQty] = useState(1)
  const [notes, setNotes] = useState('')
  useEffect(() => { setQty(1); setNotes('') }, [item?.product_id])
  if (!item) return null
  const orderable = b.status === 'Active' && item.is_available
  return (
    <Modal open onClose={onClose} title={item.product_name} eyebrow={`${b.business_name} · ${item.category}`}>
      {item.description && <p className="text-[14px] leading-relaxed text-ivory-dim">{item.description}</p>}
      <div className="mt-3 flex items-baseline gap-2">
        <span className="price text-[20px] text-ivory">{egp(item.final_price)}</span>
        {item.discount_amount > 0 && <span className="price text-[13px] text-fog line-through">{egp(item.price)}</span>}
        {item.discount_amount > 0 && <span className="chip border-pink/40 text-pink">−{egp(item.discount_amount)}</span>}
      </div>
      {!orderable ? (
        <p className="mt-4 text-[13px] text-coral">{b.status !== 'Active' ? 'This business is not taking orders right now.' : 'This item is sold out for now.'}</p>
      ) : user?.role !== 'customer' ? (
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-[13px] text-mist">Sign in as a customer to order.</p>
          <button className="btn-primary" onClick={() => navigate('/', { state: { need: 'customer' } })}>Sign in</button>
        </div>
      ) : (
        <>
          <label className="mt-5 block">
            <span className="label">Note for the kitchen <span className="font-normal text-fog">(optional)</span></span>
            <textarea className="field min-h-[70px] resize-none" maxLength={255} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. extra sauce, no onions" />
          </label>
          <div className="mt-5 flex items-center justify-between gap-3">
            <QtyStepper value={qty} onChange={setQty} disabled={busy} />
            <button className="btn-primary flex-1" disabled={busy}
              onClick={async () => { if (await add(item.product_id, qty, notes.trim() || null)) onClose() }}>
              {busy ? <Spinner /> : null} Add to bag · <span className="price">{egp(item.final_price * qty)}</span>
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

function Heart({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick() }} aria-pressed={on} aria-label={label} title={label}
      className={`rounded-xs p-1.5 transition-colors ${on ? 'text-pink' : 'text-fog hover:text-pink'}`}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" aria-hidden>
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
      </svg>
    </button>
  )
}

export default function BusinessPage() {
  const { id } = useParams()
  const user = useSession((s) => s.user)
  const profile = useCustomer((s) => s.profile)
  const { data: b, error, loading, reload } = useLoad(() => api.get<BusinessDetails>(`/api/businesses/${id}`), [id])
  const [cat, setCat] = useState<string>('All')
  const [q, setQ] = useState('')
  const [item, setItem] = useState<MenuItem | null>(null)
  const [favB, setFavB] = useState(false)
  const [favP, setFavP] = useState<Set<number>>(new Set())

  useEffect(() => { setCat('All'); setQ('') }, [id])
  useEffect(() => {
    if (user?.role !== 'customer') return
    api.get<{ favorites: { product_id: number }[]; favorite_businesses: { business_id: number }[] }>('/api/customer/home')
      .then((h) => { setFavB(h.favorite_businesses.some((x) => x.business_id === Number(id))); setFavP(new Set(h.favorites.map((x) => x.product_id))) })
      .catch(() => {})
  }, [user, id])

  const categories = useMemo(() => ['All', ...new Set((b?.menu || []).map((m) => m.category))], [b])
  const items = useMemo(() => (b?.menu || []).filter((m) =>
    (cat === 'All' || m.category === cat) &&
    (!q.trim() || `${m.product_name} ${m.description || ''}`.toLowerCase().includes(q.trim().toLowerCase()))), [b, cat, q])

  async function toggleFav(item_id: number, item_type: 'Business' | 'Product') {
    if (user?.role !== 'customer') return toast.info('Sign in as a customer to keep favorites.')
    try {
      const r = await api.post('/api/customer/favorites', { item_id, item_type })
      if (item_type === 'Business') setFavB((v) => !v)
      else setFavP((s) => { const n = new Set(s); n.has(item_id) ? n.delete(item_id) : n.add(item_id); return n })
      toast.success(r.message)
    } catch (e: any) { toast.error(e.message) }
  }

  if (loading) return <OverlayPage><div className="flex h-64 items-center justify-center"><Spinner className="h-6 w-6 text-cyan" /></div></OverlayPage>
  if (error || !b) return <OverlayPage><ErrorNote message={error || 'This business could not be found.'} onRetry={reload} /></OverlayPage>

  const identity = identityOf(b)
  const outside = profile?.active_zone_id != null && profile.active_zone_id !== b.zone_id
  const kind = b.business_type === 'Pharmacy' ? (b.pharmacy_type || 'Pharmacy') : [b.cuisine_type, b.food_category].filter(Boolean).join(' · ')
  const banner = b.status === 'Pending' ? { tone: 'amber', text: 'Opening soon: this business is waiting for approval, so its menu is a preview.' }
    : b.status === 'Suspended' ? { tone: 'coral', text: 'Temporarily not taking orders.' }
    : !b.is_open_now ? { tone: 'amber', text: `Closed right now. Opening hours: ${hours(b.opening_hour, b.closing_hour)}.` }
    : outside ? { tone: 'amber', text: `${b.business_name} delivers in ${b.zone_name} only. Your active address is in ${profile?.active_zone}; switch it in your account to order here.` }
    : null

  return (
    <OverlayPage>
      <Cover b={b} id={identity} />

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="eyebrow text-gold">{ARCHETYPE_LABEL[archetypeOf(b)]} · {b.zone_name}</div>
              <h1 className="display mt-1 text-[40px] leading-none sm:text-[48px]">{b.business_name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-mist">
                <span>{kind}</span>
                <span className="inline-flex items-center gap-1.5"><Stars value={b.avg_rating} /><span className="font-mono text-ivory-dim">{rating(b.avg_rating)}</span><span>({b.number_of_ratings} {b.number_of_ratings === 1 ? 'rating' : 'ratings'})</span></span>
              </div>
            </div>
            <Heart on={favB} onClick={() => toggleFav(b.business_id, 'Business')} label={favB ? 'Remove from favorites' : 'Save to favorites'} />
          </div>
          {b.description && <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-ivory-dim">{b.description}</p>}
          {banner && (
            <div className={`mt-4 rounded-sm border px-4 py-2.5 text-[13px] ${banner.tone === 'coral' ? 'border-coral/40 bg-coral/[0.06] text-coral' : 'border-amber/35 bg-amber/[0.05] text-amber'}`}>{banner.text}</div>
          )}

          {/* menu */}
          <section className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="display text-[30px]">{b.business_type === 'Pharmacy' ? 'Shelves' : 'Menu'}</h2>
              <input className="field h-9 max-w-[240px] py-1.5 text-[13px]" placeholder="Search this menu" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search this menu" />
            </div>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist">
              {categories.map((c) => (
                <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
                  className={`shrink-0 rounded-xs border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${cat === c ? 'border-cyan/60 bg-cyan/[0.08] text-cyan' : 'border-slate-line text-mist hover:text-ivory'}`}>{c}</button>
              ))}
            </div>
            {items.length === 0 ? <Empty title="Nothing here">{q ? 'No item matches your search.' : 'This business has no items yet.'}</Empty> : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {items.map((m) => (
                  <li key={m.product_id}>
                    <div role="button" tabIndex={0} onClick={() => setItem(m)} onKeyDown={(e) => { if (e.key === 'Enter') setItem(m) }}
                      className={`panel-flat group flex h-full cursor-pointer gap-3 px-4 py-3.5 transition-colors hover:border-cyan/40 ${m.is_available ? '' : 'opacity-55'}`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[14.5px] font-semibold">{m.product_name}</span>
                          {!m.is_available && <span className="chip border-fog/50 text-mist">Sold out</span>}
                        </div>
                        {m.description && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-mist">{m.description}</p>}
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="price text-[14px] text-ivory">{egp(m.final_price)}</span>
                          {m.discount_amount > 0 && <span className="price text-[11.5px] text-fog line-through">{egp(m.price)}</span>}
                        </div>
                      </div>
                      <div className="flex flex-col items-end justify-between">
                        <Heart on={favP.has(m.product_id)} onClick={() => toggleFav(m.product_id, 'Product')} label={favP.has(m.product_id) ? 'Remove from favorites' : 'Save to favorites'} />
                        {m.is_available && b.status === 'Active' && (
                          <span className="flex h-8 w-8 items-center justify-center rounded-xs border border-cyan/40 text-cyan transition-colors group-hover:bg-cyan group-hover:text-night-950" aria-hidden>+</span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* reviews */}
          <section className="mt-9">
            <h2 className="display text-[30px]">What people said</h2>
            {b.reviews.length === 0 ? <Empty title="No reviews yet">Order and be the first to leave feedback.</Empty> : (
              <ul className="mt-3 space-y-2">
                {b.reviews.map((r) => (
                  <li key={r.feedback_id} className="panel-flat px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[14px] font-semibold">{r.headline}</span>
                      <Stars value={r.rating} />
                    </div>
                    {r.description && <p className="mt-1 text-[13px] leading-snug text-ivory-dim">{r.description}</p>}
                    <div className="mt-1.5 text-[11.5px] text-fog">{r.reviewer} · {date(r.feedback_date)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* side facts */}
        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <div className="panel-flat px-4 py-3.5 text-[13px]">
            <dl className="space-y-2.5">
              <Fact k="Status" v={<span className={b.status === 'Active' && b.is_open_now ? 'text-mint' : 'text-amber'}>{b.status === 'Active' ? (b.is_open_now ? 'Open now' : 'Closed now') : b.status === 'Pending' ? 'Opening soon' : 'Paused'}</span>} />
              <Fact k="Hours" v={<span className="font-mono">{hours(b.opening_hour, b.closing_hour)}</span>} />
              <Fact k="Delivery time" v={<span className="font-mono">~{b.expected_delivery_time} min</span>} />
              <Fact k="Delivery fee" v={<span className="font-mono">{egp(b.delivery_fee)}</span>} />
              <Fact k="Delivers in" v={b.zone_name} />
              {b.phones.length > 0 && <Fact k="Phone" v={<span className="font-mono">{b.phones.join(', ')}</span>} />}
              {b.link_website && <Fact k="Website" v={<span className="break-all">{b.link_website}</span>} />}
            </dl>
          </div>
          <p className="px-1 text-[11.5px] leading-relaxed text-fog">You can order from several places at once: each business becomes its own delivery with its own fee.</p>
        </aside>
      </div>
      <ItemDialog item={item} b={b} onClose={() => setItem(null)} />
    </OverlayPage>
  )
}

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex items-start justify-between gap-4"><dt className="text-fog">{k}</dt><dd className="text-right text-ivory-dim">{v}</dd></div>
}

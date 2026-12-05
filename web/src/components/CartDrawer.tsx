// The customer's bag: the active cart stored in SQL (Create_Cart / Add_To_Cart / Remove_From_Cart).
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCustomer, cartCount } from '../store/customer'
import { useCity } from '../store/city'
import { BusinessMark } from './brand'
import { ProductThumb } from './BusinessCard'
import { Empty, Spinner } from './ui'
import { egp } from '../lib/format'
import type { CartItem } from '../lib/types'

export function groupByBusiness(items: CartItem[]) {
  const map = new Map<number, { business_id: number; business_name: string; items: CartItem[]; subtotal: number }>()
  for (const it of items) {
    const g = map.get(it.business_id) || { business_id: it.business_id, business_name: it.business_name, items: [], subtotal: 0 }
    g.items.push(it); g.subtotal += it.line_total
    map.set(it.business_id, g)
  }
  return [...map.values()]
}

export function QtyStepper({ value, onChange, disabled, min = 1 }: { value: number; onChange: (v: number) => void; disabled?: boolean; min?: number }) {
  return (
    <div className="inline-flex items-center rounded-xs border border-slate-line">
      <button className="h-7 w-7 text-mist hover:text-ivory disabled:opacity-40" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label="Fewer">−</button>
      <span className="w-7 text-center font-mono text-[12.5px] tabular-nums">{value}</span>
      <button className="h-7 w-7 text-mist hover:text-ivory disabled:opacity-40" disabled={disabled || value >= 99} onClick={() => onChange(value + 1)} aria-label="More">+</button>
    </div>
  )
}

function Line({ it }: { it: CartItem }) {
  const { setQuantity, remove, setNotes, busy } = useCustomer()
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(it.notes || '')
  useEffect(() => setNote(it.notes || ''), [it.notes])
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <ProductThumb p={it} size={52} className={`h-[52px] w-[52px] ${it.is_available ? '' : 'opacity-50'}`} />
        <div className="min-w-0 flex-1">
          <div className={`text-[13.5px] font-semibold ${it.is_available ? '' : 'text-mist line-through'}`}>{it.product_name}</div>
          <div className="font-mono text-[11.5px] text-mist">{egp(it.unit_price)} each</div>
          {!it.is_available && <div className="mt-0.5 text-[11.5px] text-coral">No longer available; remove it to check out.</div>}
        </div>
        <div className="price text-[13px]">{egp(it.line_total)}</div>
      </div>
      {editing ? (
        <div className="mt-2 flex gap-2">
          <input className="field h-8 py-1 text-[12.5px]" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. no onions" autoFocus
            onKeyDown={async (e) => { if (e.key === 'Enter' && await setNotes(it.product_id, it.quantity, note.trim())) setEditing(false) }} />
          <button className="btn-ghost btn-sm" disabled={busy} onClick={async () => { if (await setNotes(it.product_id, it.quantity, note.trim())) setEditing(false) }}>Save</button>
        </div>
      ) : (
        <button className="mt-1 block max-w-full truncate text-left text-[12px] text-fog hover:text-cyan" onClick={() => setEditing(true)}>
          {it.notes ? <>Note: <span className="text-ivory-dim">{it.notes}</span></> : '+ Add a note for the kitchen'}
        </button>
      )}
      <div className="mt-2 flex items-center justify-between">
        <QtyStepper value={it.quantity} disabled={busy} onChange={(q) => setQuantity(it.product_id, q)} />
        <button className="text-[12px] text-mist hover:text-coral" disabled={busy} onClick={() => remove(it.product_id)}>Remove</button>
      </div>
    </li>
  )
}

export function CartDrawer() {
  const { cart, cartOpen, setCartOpen, busy, profile } = useCustomer()
  const businesses = useCity((s) => s.businesses)
  const navigate = useNavigate()
  useEffect(() => {
    if (!cartOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setCartOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cartOpen, setCartOpen])
  if (!cartOpen) return null
  const groups = groupByBusiness(cart?.items || [])
  const fee = cart?.zone_delivery_fee ?? null
  const subtotal = groups.reduce((s, g) => s + g.subtotal, 0)
  const fees = fee != null ? fee * groups.length : null
  const unavailable = (cart?.items || []).some((i) => !i.is_available)

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Your bag">
      <div className="absolute inset-0 bg-night-950/60 backdrop-blur-[2px] anim-fade-in" onClick={() => setCartOpen(false)} />
      <aside className="panel absolute bottom-0 right-0 top-0 flex w-[min(420px,100vw)] flex-col rounded-none border-y-0 border-r-0 anim-fade-in">
        <div className="flex items-center justify-between border-b hairline px-5 py-4">
          <div>
            <div className="eyebrow">Your bag</div>
            <div className="text-[13px] text-mist">{cartCount(cart)} items{groups.length > 1 ? ` from ${groups.length} places` : ''}</div>
          </div>
          <div className="flex items-center gap-3">
            {busy && <Spinner />}
            <button className="text-mist hover:text-ivory" onClick={() => setCartOpen(false)} aria-label="Close bag">
              <svg viewBox="0 0 20 20" className="h-5 w-5"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" /></svg>
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-5">
          {groups.length === 0 ? (
            <Empty title="Your bag is empty">Walk into any lit storefront and add something from its menu.</Empty>
          ) : groups.map((g) => {
            const b = businesses.find((x) => x.business_id === g.business_id)
            return (
              <section key={g.business_id} className="border-b hairline py-3 last:border-0">
                <div className="flex items-center gap-2.5">
                  {b && <BusinessMark business={b} size={26} glow={false} />}
                  <div className="flex-1 text-[13px] font-bold">{g.business_name}</div>
                  <div className="font-mono text-[11.5px] text-mist">{egp(g.subtotal)}</div>
                </div>
                <ul className="divide-y divide-white/[0.04]">{g.items.map((it) => <Line key={it.product_id} it={it} />)}</ul>
              </section>
            )
          })}
        </div>
        {groups.length > 0 && (
          <div className="border-t hairline px-5 py-4">
            <dl className="space-y-1 text-[13px]">
              <div className="flex justify-between"><dt className="text-mist">Subtotal</dt><dd className="price">{egp(subtotal)}</dd></div>
              <div className="flex justify-between">
                <dt className="text-mist">Delivery{groups.length > 1 ? ` (${groups.length} × ${egp(fee)})` : ''}</dt>
                <dd className="price">{fees != null ? egp(fees) : 'Set an address'}</dd>
              </div>
              <div className="flex justify-between border-t hairline pt-2 text-[15px] font-bold"><dt>Estimated total</dt><dd className="price text-cyan">{egp(subtotal + (fees || 0))}</dd></div>
            </dl>
            {!profile?.active_address_id && <p className="mt-2 text-[12px] text-amber">Add a delivery address in your account before checking out.</p>}
            <button className="btn-primary mt-3 w-full" disabled={unavailable || busy}
              onClick={() => { setCartOpen(false); navigate('/checkout') }}>
              Review &amp; check out
            </button>
            <p className="mt-2 text-center text-[11px] text-fog">Vouchers and payment are chosen on the next step.</p>
          </div>
        )}
      </aside>
    </div>
  )
}

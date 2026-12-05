// Checkout: quote per business (zone fee each), voucher via Calculate_Voucher_Discount,
// payment method, then Checkout_Cart. The database decides; this page only shows its answer.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, qs } from '../../lib/api'
import type { Card, CartItem, Voucher } from '../../lib/types'
import { useCustomer } from '../../store/customer'
import { useCity } from '../../store/city'
import { toast } from '../../store/toast'
import { OverlayPage } from '../../components/Overlay'
import { BusinessMark } from '../../components/brand'
import { ProductThumb } from '../../components/BusinessCard'
import { Empty, ErrorNote, Modal, Spinner, useLoad } from '../../components/ui'
import { date, egp } from '../../lib/format'
import { AddCardForm } from './forms'

interface Quote {
  cart_id: number | null
  zone_delivery_fee: number | null
  businesses: { business_id: number; business_name: string; items: CartItem[]; subtotal: number; delivery_fee: number }[]
  subtotal: number; delivery_fees: number; discount: number; total: number
}

type Method = 'Cash' | 'Card' | 'Wallet'

export default function Checkout() {
  const navigate = useNavigate()
  const businesses = useCity((s) => s.businesses)
  const { profile, refresh } = useCustomer()
  const [voucher, setVoucher] = useState<number | ''>('')
  const [method, setMethod] = useState<Method>('Cash')
  const [card, setCard] = useState<number | ''>('')
  const [addCard, setAddCard] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState<{ order_id: number | null; message: string; total: number } | null>(null)

  const quote = useLoad(() => api.get<Quote>('/api/customer/cart/quote' + qs({ voucher_id: voucher || null })), [voucher])
  const vouchers = useLoad(() => api.get<Voucher[]>('/api/customer/vouchers'), [])
  const cards = useLoad(() => api.get<Card[]>('/api/customer/cards'), [])
  useEffect(() => { if (cards.data?.length && card === '') setCard(cards.data[0].card_id) }, [cards.data, card])

  async function place() {
    if (!quote.data) return
    setPlacing(true)
    try {
      const r = await api.post<{ message: string; order_id: number | null }>('/api/customer/checkout', {
        payment_method: method, card_id: method === 'Card' ? card || null : null, voucher_id: voucher || null,
      })
      setPlaced({ order_id: r.order_id, message: r.message, total: quote.data.total })
      await refresh()
    } catch (e: any) { toast.error(e.message, ) } finally { setPlacing(false) }
  }

  if (placed) {
    return (
      <OverlayPage>
        <div className="panel mx-auto max-w-lg p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-mint/50 text-mint shadow-[0_0_30px_rgba(94,242,176,.25)]">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          </div>
          <div className="eyebrow mt-5">Order placed{placed.order_id ? ` · #${placed.order_id}` : ''}</div>
          <h1 className="display mt-2 text-[38px] leading-tight">Riders are on their way.</h1>
          <p className="mt-2 text-[14px] text-mist">{placed.message}</p>
          <p className="price mt-3 text-[18px] text-cyan">{egp(placed.total)}</p>
          <div className="mt-6 flex justify-center gap-2">
            {placed.order_id && <Link className="btn-primary" to={`/orders/${placed.order_id}`}>Track this order</Link>}
            <Link className="btn-ghost" to="/">Keep browsing</Link>
          </div>
        </div>
      </OverlayPage>
    )
  }

  const q = quote.data
  const empty = q && q.businesses.length === 0
  const unavailable = q?.businesses.some((g) => g.items.some((i) => !i.is_available))
  const wallet = profile?.wallet_balance ?? 0
  const blocked = !q || empty || unavailable || !profile?.active_address_id || (method === 'Card' && !card) || placing

  return (
    <OverlayPage>
      <div className="eyebrow">Checkout</div>
      <h1 className="display mt-1 text-[44px] leading-none">Review your order</h1>

      {quote.error && <div className="mt-4"><ErrorNote message={quote.error} onRetry={quote.reload} /></div>}
      {quote.loading && !q && <div className="flex h-40 items-center justify-center"><Spinner className="h-6 w-6 text-cyan" /></div>}
      {empty && <Empty title="Your bag is empty"><Link className="btn-link" to="/">Find something to eat</Link></Empty>}

      {q && !empty && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <section className="panel-flat px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="eyebrow">Deliver to</div>
                  {profile?.active_address ? (
                    <div className="mt-1 text-[14.5px]"><span className="font-semibold">{profile.active_address}</span> <span className="text-mist">· {profile.active_zone}</span></div>
                  ) : <div className="mt-1 text-[14px] text-amber">You have no active address yet.</div>}
                </div>
                <Link className="btn-link" to="/account">Change</Link>
              </div>
            </section>

            {q.businesses.map((g) => {
              const b = businesses.find((x) => x.business_id === g.business_id)
              return (
                <section key={g.business_id} className="panel-flat px-5 py-4">
                  <div className="flex items-center gap-3">
                    {b && <BusinessMark business={b} size={32} glow={false} />}
                    <div className="flex-1">
                      <div className="text-[14.5px] font-bold">{g.business_name}</div>
                      <div className="text-[11.5px] text-mist">Its own delivery{b ? ` · ~${b.expected_delivery_time} min` : ''}</div>
                    </div>
                  </div>
                  <ul className="mt-3 divide-y divide-white/[0.04] text-[13.5px]">
                    {g.items.map((it) => (
                      <li key={it.product_id} className="flex items-start gap-3 py-2">
                        <ProductThumb p={it} size={44} className="h-[44px] w-[44px]" />
                        <span className="mt-0.5 font-mono text-[12px] text-mist">{it.quantity}×</span>
                        <span className="flex-1">
                          <span className={it.is_available ? '' : 'text-coral line-through'}>{it.product_name}</span>
                          {it.notes && <span className="block text-[11.5px] text-fog">“{it.notes}”</span>}
                          {!it.is_available && <span className="block text-[11.5px] text-coral">Sold out: remove it from your bag first.</span>}
                        </span>
                        <span className="price">{egp(it.line_total)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex justify-between border-t hairline pt-2 text-[12.5px] text-mist">
                    <span>Subtotal {egp(g.subtotal)} · delivery {egp(g.delivery_fee)}</span>
                    <span className="price text-ivory-dim">{egp(g.subtotal + g.delivery_fee)}</span>
                  </div>
                </section>
              )
            })}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <section className="panel-flat px-5 py-4">
              <div className="eyebrow mb-2">Voucher</div>
              <select className="field" value={voucher} onChange={(e) => setVoucher(e.target.value ? Number(e.target.value) : '')} aria-label="Voucher">
                <option value="">No voucher</option>
                {(vouchers.data || []).map((v) => (
                  <option key={v.voucher_id} value={v.voucher_id}>{v.promo_code} · {v.is_percentage ? `${v.amount}% off` : `${egp(v.amount)} off`} · until {date(v.expiry_date)}</option>
                ))}
              </select>
              {vouchers.data?.length === 0 && <p className="mt-1.5 text-[11.5px] text-fog">You have no unused vouchers.</p>}
            </section>

            <section className="panel-flat px-5 py-4">
              <div className="eyebrow mb-2">Payment</div>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
                {(['Cash', 'Card', 'Wallet'] as Method[]).map((m) => (
                  <button key={m} role="radio" aria-checked={method === m} onClick={() => setMethod(m)}
                    className={`rounded-xs border px-2 py-2 text-[12.5px] font-semibold ${method === m ? 'border-cyan/60 bg-cyan/[0.08] text-cyan' : 'border-slate-line text-mist hover:text-ivory'}`}>{m}</button>
                ))}
              </div>
              {method === 'Wallet' && (
                <p className={`mt-2 text-[12px] ${wallet < q.total ? 'text-coral' : 'text-mist'}`}>Wallet balance {egp(wallet)}{wallet < q.total ? ': not enough for this order.' : '.'}</p>
              )}
              {method === 'Card' && (
                <div className="mt-2.5">
                  {(cards.data || []).length > 0 ? (
                    <select className="field" value={card} onChange={(e) => setCard(Number(e.target.value))} aria-label="Card">
                      {cards.data!.map((c) => <option key={c.card_id} value={c.card_id}>•••• {c.last_four_digits} · {c.card_holder_name} · exp {date(c.expiration_date)}</option>)}
                    </select>
                  ) : <p className="text-[12px] text-mist">No saved cards yet.</p>}
                  <button className="btn-link mt-2" onClick={() => setAddCard(true)}>+ Add a card</button>
                </div>
              )}
              {method === 'Cash' && <p className="mt-2 text-[12px] text-mist">Pay the rider at the door.</p>}
            </section>

            <section className="panel px-5 py-4">
              <dl className="space-y-1.5 text-[13.5px]">
                <div className="flex justify-between"><dt className="text-mist">Subtotal</dt><dd className="price">{egp(q.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-mist">Delivery ({q.businesses.length} × {egp(q.zone_delivery_fee)})</dt><dd className="price">{egp(q.delivery_fees)}</dd></div>
                {q.discount > 0 && <div className="flex justify-between text-pink"><dt>Voucher</dt><dd className="price">−{egp(q.discount)}</dd></div>}
                <div className="flex justify-between border-t hairline pt-2 text-[17px] font-bold"><dt>Total</dt><dd className="price text-cyan">{egp(q.total)}</dd></div>
              </dl>
              <button className="btn-primary mt-4 w-full" disabled={!!blocked} onClick={place}>
                {placing && <Spinner />} Place order · {egp(q.total)}
              </button>
              {quote.loading && <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-fog"><Spinner className="h-3 w-3" /> Updating the total…</p>}
              <p className="mt-2 text-[11px] leading-relaxed text-fog">The database checks opening hours, availability, your zone and your balance when you place the order.</p>
              <button className="btn-link mt-1" onClick={() => navigate(-1)}>Keep shopping</button>
            </section>
          </aside>
        </div>
      )}
      <Modal open={addCard} onClose={() => setAddCard(false)} title="Add a card">
        <AddCardForm onDone={() => { setAddCard(false); setCard(''); cards.reload() }} />
      </Modal>
    </OverlayPage>
  )
}

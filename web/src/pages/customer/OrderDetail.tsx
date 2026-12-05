// One order: deliveries with progress and ETA, items, payment, cancel (Cancel_Order),
// reorder (Reorder), feedback (Submit_Feedback) and rider rating (Rate_Rider).
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../lib/api'
import type { Address } from '../../lib/types'
import { toast } from '../../store/toast'
import { useCustomer } from '../../store/customer'
import { OverlayPage } from '../../components/Overlay'
import { Stars } from '../../components/brand'
import { ProductThumb } from '../../components/BusinessCard'
import { ErrorNote, Input, Modal, Spinner, StatusChip, confirmAction, useLoad } from '../../components/ui'
import { dateTime, egp, minutesUntil, time } from '../../lib/format'

interface Sub {
  suborder_id: number; business_id: number; business_name: string; status: string; total_price: number; delivery_fee: number
  delivery_id: number | null; rider_name: string | null; assigned_at: string | null; picked_up_at: string | null; delivered_at: string | null
  expected_delivery_time: number; has_feedback: number; rider_rating: number | null; eta: string | null
}
interface Detail {
  order_id: number; order_date: string; zone_name: string; status: string; number_of_suborders: number; discount_amount: number
  total_amount: number; payment_method: string | null; refunded_amount: number; now: string
  suborders: Sub[]
  items: { product_id: number; product_name: string; business_id: number; quantity: number; notes: string | null; unit_price: number; line_total: number }[]
  payment: { amount: number; refunded_amount: number; method: string } | null
  cancel_refund: number
}

const STEPS = ['Assigned', 'Picked Up', 'Delivered'] as const

function Progress({ s, now }: { s: Sub; now: string }) {
  if (s.status === 'Cancelled') return <div className="mt-3 text-[12.5px] text-mist">This delivery was cancelled.</div>
  const idx = STEPS.indexOf(s.status as any)
  const times = [s.assigned_at, s.picked_up_at, s.delivered_at]
  const mins = s.status !== 'Delivered' ? minutesUntil(s.eta, now) : null
  return (
    <div className="mt-4">
      <div className="grid grid-cols-3 gap-1">
        {STEPS.map((st, i) => (
          <div key={st}>
            <div className={`h-1 rounded-full ${i <= idx ? 'bg-gradient-to-r from-cyan to-violet shadow-[0_0_10px_rgba(63,224,240,.5)]' : 'bg-night-700'}`} />
            <div className={`mt-1.5 text-[11.5px] font-semibold ${i <= idx ? 'text-ivory' : 'text-fog'}`}>{st === 'Assigned' ? 'Rider assigned' : st}</div>
            <div className="font-mono text-[10.5px] text-fog">{times[i] ? time(times[i]) : '—'}</div>
          </div>
        ))}
      </div>
      {mins != null && <div className="mt-2 text-[12.5px] text-cyan">{mins <= 1 ? 'Arriving now' : `About ${mins} min away`} · expected ~{time(s.eta)}</div>}
    </div>
  )
}

function FeedbackForm({ sub, onDone }: { sub: Sub; onDone: () => void }) {
  const [rating, setRating] = useState(5)
  const [headline, setHeadline] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!headline.trim()) return setErr('Give your review a short headline.')
    setBusy(true)
    try {
      const r = await api.post(`/api/customer/suborders/${sub.suborder_id}/feedback`, { headline: headline.trim(), description: description.trim() || null, rating })
      toast.success(r.message); onDone()
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <RatingPicker value={rating} onChange={setRating} />
      <Input label="Headline" maxLength={100} value={headline} onChange={(e) => { setHeadline(e.target.value); setErr(null) }} error={err} />
      <label><span className="label">Details <span className="font-normal text-fog">(optional)</span></span>
        <textarea className="field min-h-[80px] resize-none" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <button className="btn-primary" disabled={busy}>{busy && <Spinner />} Send feedback</button>
    </form>
  )
}

function RatingPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Rating" className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} role="radio" aria-checked={value === n} onClick={() => onChange(n)} aria-label={`${n} stars`}
          className={`h-9 w-9 rounded-xs border text-[16px] ${n <= value ? 'border-amber/60 text-amber' : 'border-slate-line text-fog'}`}>★</button>
      ))}
    </div>
  )
}

export default function OrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const refresh = useCustomer((s) => s.refresh)
  const { data: o, error, loading, reload } = useLoad(() => api.get<Detail>(`/api/customer/orders/${id}`), [id])
  const [feedbackFor, setFeedbackFor] = useState<Sub | null>(null)
  const [rateFor, setRateFor] = useState<Sub | null>(null)
  const [riderStars, setRiderStars] = useState(5)
  const [reorderOpen, setReorderOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const addresses = useLoad(() => (reorderOpen ? api.get<Address[]>('/api/customer/addresses') : Promise.resolve([] as Address[])), [reorderOpen])

  if (loading && !o) return <OverlayPage back={{ to: '/orders', label: 'All orders' }}><div className="flex h-40 items-center justify-center"><Spinner className="h-6 w-6 text-cyan" /></div></OverlayPage>
  if (error || !o) return <OverlayPage back={{ to: '/orders', label: 'All orders' }}><ErrorNote message={error || 'Order not found.'} onRetry={reload} /></OverlayPage>

  const cancellable = o.status === 'Placed' || o.status === 'In Progress'

  async function cancel() {
    const ok = await confirmAction({
      title: `Cancel order #${o!.order_id}?`, danger: true, confirm: 'Cancel order',
      body: <>Deliveries that have not been picked up yet will be cancelled. {o!.cancel_refund > 0 ? <>If the database accepts, <b className="text-ivory">{egp(o!.cancel_refund)}</b> goes back to your {o!.payment_method === 'Cash' ? 'account' : o!.payment_method?.toLowerCase()}.</> : null} This cannot be undone.</>,
    })
    if (!ok) return
    setBusy(true)
    try { const r = await api.post(`/api/customer/orders/${o!.order_id}/cancel`); toast.success(r.message); reload(); refresh() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }

  async function reorder(address_id: number) {
    setBusy(true)
    try {
      const r = await api.post(`/api/customer/orders/${o!.order_id}/reorder`, { address_id })
      toast.success(r.message); setReorderOpen(false); refresh(); navigate('/orders')
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }

  async function rateRider() {
    if (!rateFor) return
    setBusy(true)
    try { const r = await api.post(`/api/customer/suborders/${rateFor.suborder_id}/rate-rider`, { rating: riderStars }); toast.success(r.message); setRateFor(null); reload() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }

  return (
    <OverlayPage back={{ to: '/orders', label: 'All orders' }}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Order #{o.order_id} · {dateTime(o.order_date)}</div>
          <h1 className="display mt-1 text-[44px] leading-none">{o.status === 'Delivered' ? 'Delivered' : o.status === 'Cancelled' ? 'Cancelled' : 'On its way'}</h1>
          <div className="mt-2 flex items-center gap-2 text-[13px] text-mist"><StatusChip status={o.status} /> {o.zone_name}</div>
        </div>
        <div className="flex gap-2">
          {cancellable && <button className="btn-danger" disabled={busy} onClick={cancel}>Cancel order</button>}
          <button className="btn-ghost" disabled={busy} onClick={() => setReorderOpen(true)}>Order again</button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          {o.suborders.map((s) => {
            const lines = o.items.filter((i) => i.business_id === s.business_id)
            return (
              <section key={s.suborder_id} className="panel-flat px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-bold">{s.business_name}</div>
                    <div className="text-[12px] text-mist">{s.rider_name ? `Rider: ${s.rider_name}` : 'Waiting for a rider'}</div>
                  </div>
                  <StatusChip status={s.status} />
                </div>
                <Progress s={s} now={o.now} />
                <ul className="mt-4 divide-y divide-white/[0.04] border-t hairline text-[13px]">
                  {lines.map((i) => (
                    <li key={i.product_id} className="flex items-center gap-3 py-2">
                      <ProductThumb p={i} size={40} className="h-[40px] w-[40px]" />
                      <span className="font-mono text-[12px] text-mist">{i.quantity}×</span>
                      <span className="flex-1">{i.product_name}{i.notes && <span className="block text-[11.5px] text-fog">“{i.notes}”</span>}</span>
                      <span className="price">{egp(i.line_total)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex justify-between text-[12px] text-mist"><span>Items {egp(s.total_price)} · delivery {egp(s.delivery_fee)}</span></div>
                {s.status === 'Delivered' && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t hairline pt-3">
                    {s.has_feedback ? <span className="text-[12px] text-mint">Thanks for your feedback.</span>
                      : <button className="btn-ghost btn-sm" onClick={() => setFeedbackFor(s)}>Review {s.business_name}</button>}
                    {s.rider_name && (s.rider_rating != null
                      ? <span className="inline-flex items-center gap-1.5 text-[12px] text-mist">You rated the rider <Stars value={s.rider_rating} size={10} /></span>
                      : <button className="btn-ghost btn-sm" onClick={() => { setRiderStars(5); setRateFor(s) }}>Rate {s.rider_name}</button>)}
                  </div>
                )}
              </section>
            )
          })}
        </div>
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="panel px-5 py-4">
            <div className="eyebrow mb-2">Payment</div>
            <dl className="space-y-1.5 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-mist">Method</dt><dd>{o.payment?.method || o.payment_method || '—'}</dd></div>
              {o.discount_amount > 0 && <div className="flex justify-between text-pink"><dt>Voucher</dt><dd className="price">−{egp(o.discount_amount)}</dd></div>}
              <div className="flex justify-between border-t hairline pt-2 text-[16px] font-bold"><dt>Total</dt><dd className="price text-cyan">{egp(o.total_amount)}</dd></div>
              {(o.payment?.refunded_amount || o.refunded_amount) > 0 && <div className="flex justify-between text-mint"><dt>Refunded</dt><dd className="price">{egp(o.payment?.refunded_amount || o.refunded_amount)}</dd></div>}
            </dl>
          </div>
        </aside>
      </div>

      <Modal open={!!feedbackFor} onClose={() => setFeedbackFor(null)} title={`Review ${feedbackFor?.business_name || ''}`}>
        {feedbackFor && <FeedbackForm sub={feedbackFor} onDone={() => { setFeedbackFor(null); reload() }} />}
      </Modal>
      <Modal open={!!rateFor} onClose={() => setRateFor(null)} title={`Rate ${rateFor?.rider_name || 'your rider'}`}>
        <RatingPicker value={riderStars} onChange={setRiderStars} />
        <button className="btn-primary mt-4 w-full" disabled={busy} onClick={rateRider}>{busy && <Spinner />} Send rating</button>
      </Modal>
      <Modal open={reorderOpen} onClose={() => setReorderOpen(false)} title="Order the same again" eyebrow={`From order #${o.order_id}`}>
        <p className="text-[13px] text-mist">Choose where to deliver. The database places a new order with the same items, if they are still available.</p>
        <div className="mt-3 grid gap-1.5">
          {addresses.loading && <Spinner />}
          {(addresses.data || []).map((a) => (
            <button key={a.address_id} disabled={busy} onClick={() => reorder(a.address_id)}
              className="panel-flat flex items-center justify-between px-3.5 py-2.5 text-left hover:border-cyan/40">
              <span><span className="text-[13.5px] font-semibold">{a.description}</span><span className="block text-[11.5px] text-mist">{a.zone_name}</span></span>
              {a.is_active && <span className="chip border-cyan/40 text-cyan">Active</span>}
            </button>
          ))}
        </div>
      </Modal>
    </OverlayPage>
  )
}

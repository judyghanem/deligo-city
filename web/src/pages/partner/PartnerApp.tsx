// Partner workspace: register / update the business, manage products, read performance.
import { useState, type FormEvent } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { api, qs } from '../../lib/api'
import type { MenuItem, Review } from '../../lib/types'
import { useCity } from '../../store/city'
import { toast } from '../../store/toast'
import { Bar, DashShell, RangePicker } from '../../components/DashShell'
import { BusinessMark, Stars } from '../../components/brand'
import { Photo, ProductThumb } from '../../components/BusinessCard'
import { businessPhoto } from '../../lib/photos'
import { ChangePassword } from '../../components/ChangePassword'
import { Empty, ErrorNote, Input, Modal, SectionTitle, Select, Spinner, Stat, StatusChip, confirmAction, useLoad } from '../../components/ui'
import { date, egp, hours, rating, todayISO } from '../../lib/format'

interface Biz {
  business_id: number; business_name: string; description: string | null; link_website: string | null
  business_type: 'Restaurant' | 'Pharmacy'; cuisine_type: string | null; food_category: string | null; pharmacy_type: string | null
  zone_id: number; zone_name: string; opening_hour: string; closing_hour: string; expected_delivery_time: number
  status: string; suspension_reason: string | null
}
interface Home { business: Biz | null; phones: string[]; rating: { avg_rating: number | null; ratings_count: number } | null }

const yearStart = () => `${new Date().getFullYear()}-01-01`

export default function PartnerApp() {
  const home = useLoad(() => api.get<Home>('/api/partner/home'), [])
  const b = home.data?.business
  return (
    <DashShell role="Partner" subtitle={b ? b.business_name : 'No business yet'} nav={[
      { to: '/partner', label: 'My business', end: true },
      { to: '/partner/products', label: b?.business_type === 'Pharmacy' ? 'Products' : 'Menu' },
      { to: '/partner/performance', label: 'Performance' },
      { to: '/partner/password', label: 'Password' },
    ]}>
      {home.loading && !home.data && <Spinner className="h-6 w-6 text-cyan" />}
      {home.error && <ErrorNote message={home.error} onRetry={home.reload} />}
      {home.data && (
        <Routes>
          <Route index element={<Overview home={home.data} reload={home.reload} />} />
          <Route path="products" element={b ? <Products biz={b} /> : <NeedBusiness />} />
          <Route path="performance" element={b ? <Performance /> : <NeedBusiness />} />
          <Route path="password" element={<><SectionTitle eyebrow="Security" title="Change password" className="mb-5" /><div className="panel-flat p-5"><ChangePassword /></div></>} />
          <Route path="*" element={<Navigate to="/partner" replace />} />
        </Routes>
      )}
    </DashShell>
  )
}

function NeedBusiness() {
  return <Empty title="Register your business first">Once it is registered and approved by an admin, you can manage its menu here.</Empty>
}

function Overview({ home, reload }: { home: Home; reload: () => void }) {
  const b = home.business
  const [edit, setEdit] = useState(false)
  if (!b) return <RegisterBusiness onDone={reload} />
  const city = useCity.getState().businesses.find((x) => x.business_id === b.business_id)
  return (
    <>
      <SectionTitle eyebrow="My business" title={b.business_name}>
        <button className="btn-ghost btn-sm" onClick={() => setEdit(true)}>Update hours &amp; contact</button>
      </SectionTitle>
      {b.status === 'Pending' && <Note tone="amber">Waiting for an admin to approve your business. It appears in the city as “opening soon” until then.</Note>}
      {b.status === 'Suspended' && <Note tone="coral">Suspended{b.suspension_reason ? `: ${b.suspension_reason}` : ''}. Customers cannot order until a Super Admin reinstates it.</Note>}
      {b.status === 'Rejected' && <Note tone="coral">Your registration was rejected.</Note>}
      <div className="mt-5 grid gap-2 sm:grid-cols-4">
        <Stat label="Status" value={<span className="text-[18px]"><StatusChip status={b.status} /></span>} />
        <Stat label="Rating" value={rating(home.rating?.avg_rating)} sub={`${home.rating?.ratings_count ?? 0} ratings`} tone="amber" />
        <Stat label="Delivery time" value={`${b.expected_delivery_time}m`} sub="expected" />
        <Stat label="Zone" value={<span className="text-[18px]">{b.zone_name}</span>} tone="cyan" />
      </div>
      {city && <Photo src={businessPhoto(city, 1200, 360)} alt={b.business_name} className="mt-4 h-[150px] rounded-md border border-white/[0.06]" />}
      <div className="panel-flat mt-4 flex flex-wrap gap-6 p-5">
        {city ? <BusinessMark business={city} size={72} /> : null}
        <dl className="grid flex-1 grid-cols-1 gap-x-8 gap-y-2.5 text-[13.5px] sm:grid-cols-2">
          <KV k="Type" v={b.business_type === 'Pharmacy' ? `Pharmacy · ${b.pharmacy_type || '—'}` : `${b.cuisine_type || '—'} · ${b.food_category || '—'}`} />
          <KV k="Hours" v={hours(b.opening_hour, b.closing_hour)} />
          <KV k="Phones" v={home.phones.join(', ') || '—'} />
          <KV k="Website" v={b.link_website || '—'} />
          <KV k="Description" v={b.description || '—'} />
        </dl>
      </div>
      <Modal open={edit} onClose={() => setEdit(false)} title="Update business info" eyebrow="Leave a field empty to keep it">
        <UpdateBusiness b={b} onDone={() => { setEdit(false); reload() }} />
      </Modal>
    </>
  )
}

function Note({ tone, children }: { tone: 'amber' | 'coral'; children: React.ReactNode }) {
  return <div className={`mt-4 rounded-sm border px-4 py-2.5 text-[13px] ${tone === 'coral' ? 'border-coral/40 bg-coral/[0.06] text-coral' : 'border-amber/35 bg-amber/[0.05] text-amber'}`}>{children}</div>
}
function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return <div><dt className="text-[11.5px] text-fog">{k}</dt><dd className="text-ivory-dim">{v}</dd></div>
}

function useForm<T extends Record<string, any>>(init: T) {
  const [f, setF] = useState(init)
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const bind = (k: keyof T) => ({ value: (f[k] ?? '') as string, error: err[k as string], onChange: (e: any) => { setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); setErr({ ...err, [k as string]: '' }) } })
  async function run(fn: () => Promise<{ message: string }>, done: () => void) {
    setBusy(true)
    try { const r = await fn(); toast.success(r.message); done() }
    catch (e: any) { e.field ? setErr({ [e.field]: e.message }) : toast.error(e.message) } finally { setBusy(false) }
  }
  return { f, setF, err, setErr, busy, bind, run }
}

function RegisterBusiness({ onDone }: { onDone: () => void }) {
  const zones = useCity((s) => s.zones)
  const { f, bind, busy, run, setErr } = useForm({
    name: '', description: '', link_website: '', zone_id: '', opening_hour: '09:00', closing_hour: '23:00', expected_delivery_time: '30',
    phone: '', business_type: 'Restaurant', cuisine_type: '', food_category: '', pharmacy_type: '',
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!f.name.trim()) errs.name = 'Enter the business name.'
    if (!f.zone_id) errs.zone_id = 'Choose the zone.'
    if (f.phone && !/^\d{11}$/.test(f.phone)) errs.phone = 'The phone number must have exactly 11 digits.'
    if (Object.keys(errs).length) return setErr(errs)
    run(() => api.post('/api/partner/business', {
      ...f, zone_id: Number(f.zone_id), expected_delivery_time: Number(f.expected_delivery_time),
      description: f.description || null, link_website: f.link_website || null, phone: f.phone || null,
      cuisine_type: f.cuisine_type || null, food_category: f.food_category || null, pharmacy_type: f.pharmacy_type || null,
    }), onDone)
  }
  return (
    <>
      <SectionTitle eyebrow="Welcome, partner" title="Open your doors on DeliGo" />
      <p className="mt-2 max-w-xl text-[13.5px] text-mist">Register your restaurant or pharmacy. An admin reviews it; once approved, it appears on DeliGo with its menu (and its own storefront in the 3D city).</p>
      <form onSubmit={submit} noValidate className="panel-flat mt-5 grid gap-4 p-5 sm:grid-cols-2">
        <Input label="Business name" maxLength={100} {...bind('name')} />
        <Select label="Type" {...bind('business_type')}><option>Restaurant</option><option>Pharmacy</option></Select>
        {f.business_type === 'Restaurant' ? (
          <>
            <Input label="Cuisine" placeholder="e.g. Italian" maxLength={50} {...bind('cuisine_type')} />
            <Input label="Food category" placeholder="e.g. Pizza" maxLength={50} {...bind('food_category')} />
          </>
        ) : <Input label="Pharmacy type" placeholder="e.g. 24-hour" maxLength={50} {...bind('pharmacy_type')} className="sm:col-span-2" />}
        <Select label="Zone" {...bind('zone_id')}><option value="">Choose a zone</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</Select>
        <Input label="Phone (optional)" inputMode="numeric" maxLength={11} {...bind('phone')} />
        <Input label="Opens at" type="time" {...bind('opening_hour')} hint="Same opening and closing time = open 24 hours" />
        <Input label="Closes at" type="time" {...bind('closing_hour')} />
        <Input label="Expected delivery time (minutes)" type="number" min={1} max={600} {...bind('expected_delivery_time')} />
        <Input label="Website (optional)" maxLength={255} {...bind('link_website')} />
        <label className="sm:col-span-2"><span className="label">Description (optional)</span>
          <textarea className="field min-h-[80px] resize-none" maxLength={255} {...(({ error, ...r }) => r)(bind('description'))} />
        </label>
        <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy && <Spinner />} Submit for approval</button></div>
      </form>
    </>
  )
}

function UpdateBusiness({ b, onDone }: { b: Biz; onDone: () => void }) {
  const { f, bind, busy, run, setErr } = useForm({ opening_hour: b.opening_hour, closing_hour: b.closing_hour, phone: '', link_website: b.link_website || '' })
  function submit(e: FormEvent) {
    e.preventDefault()
    if (f.phone && !/^\d{11}$/.test(f.phone)) return setErr({ phone: 'The phone number must have exactly 11 digits.' })
    run(() => api.put('/api/partner/business', {
      opening_hour: f.opening_hour || null, closing_hour: f.closing_hour || null, phone: f.phone || null, link_website: f.link_website || null,
    }), onDone)
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Input label="Opens at" type="time" {...bind('opening_hour')} />
        <Input label="Closes at" type="time" {...bind('closing_hour')} />
      </div>
      <Input label="Add a phone number" inputMode="numeric" maxLength={11} {...bind('phone')} hint="11 digits; added to the business phones" />
      <Input label="Website" maxLength={255} {...bind('link_website')} />
      <button className="btn-primary" disabled={busy}>{busy && <Spinner />} Save changes</button>
    </form>
  )
}

function ProductForm({ initial, onDone }: { initial?: MenuItem; onDone: () => void }) {
  const { f, bind, busy, run, setErr } = useForm({
    name: initial?.product_name || '', description: initial?.description || '', category: initial?.category || '',
    price: initial ? String(initial.price) : '', is_available: initial ? initial.is_available : true,
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!f.name.trim()) errs.name = 'Enter the product name.'
    if (!f.category.trim()) errs.category = 'Enter a category.'
    if (!(Number(f.price) > 0)) errs.price = 'The price must be above 0.'
    if (Object.keys(errs).length) return setErr(errs)
    const body = { name: f.name.trim(), description: f.description.trim() || null, category: f.category.trim(), price: Number(f.price), is_available: f.is_available }
    run(() => (initial ? api.put(`/api/partner/products/${initial.product_id}`, body) : api.post('/api/partner/products', body)), onDone)
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <Input label="Name" maxLength={100} {...bind('name')} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Category" maxLength={50} placeholder="e.g. Desserts" {...bind('category')} />
        <Input label="Price (EGP)" type="number" step="0.01" min="0.01" {...bind('price')} />
      </div>
      <label><span className="label">Description (optional)</span>
        <textarea className="field min-h-[70px] resize-none" maxLength={255} value={f.description} onChange={bind('description').onChange} />
      </label>
      <label className="flex items-center gap-2 text-[13px] text-ivory-dim">
        <input type="checkbox" className="accent-cyan" checked={f.is_available} onChange={bind('is_available').onChange} /> Available to order
      </label>
      <button className="btn-primary" disabled={busy}>{busy && <Spinner />} {initial ? 'Save product' : 'Add product'}</button>
    </form>
  )
}

function Products({ biz }: { biz: Biz }) {
  const { data, loading, error, reload } = useLoad(() => api.get<MenuItem[]>('/api/partner/products'), [])
  const [form, setForm] = useState<{ open: boolean; initial?: MenuItem }>({ open: false })
  const [disc, setDisc] = useState<MenuItem | null>(null)
  const [discount, setDiscount] = useState('0')
  const [busy, setBusy] = useState(false)

  async function toggle(m: MenuItem) {
    const next = !m.is_available
    if (!next && !(await confirmAction({ title: `Mark “${m.product_name}” as sold out?`, body: 'Customers will not be able to order it until you make it available again.', confirm: 'Mark sold out' }))) return
    try { const r = await api.post(`/api/partner/products/${m.product_id}/availability`, { is_available: next }); toast.success(r.message); reload() }
    catch (e: any) { toast.error(e.message) }
  }
  async function saveDiscount() {
    if (!disc) return
    setBusy(true)
    try { const r = await api.post(`/api/partner/products/${disc.product_id}/discount`, { discount_amount: Number(discount) }); toast.success(r.message); setDisc(null); reload() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }

  const groups = [...new Set((data || []).map((m) => m.category))]
  return (
    <>
      <SectionTitle eyebrow={biz.business_name} title={biz.business_type === 'Pharmacy' ? 'Products' : 'Menu'}>
        <button className="btn-primary btn-sm" onClick={() => setForm({ open: true })}>+ New product</button>
      </SectionTitle>
      {loading && !data && <Spinner className="mt-4" />}
      {error && <ErrorNote message={error} onRetry={reload} />}
      {data?.length === 0 && <Empty title="No products yet">Add your first item; it appears on your storefront straight away.</Empty>}
      {groups.map((g) => (
        <section key={g} className="mt-6">
          <h3 className="eyebrow mb-2">{g}</h3>
          <div className="panel-flat overflow-x-auto">
            <table className="table-clean">
              <thead><tr><th>Product</th><th>Price</th><th>Discount</th><th>Final</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {data!.filter((m) => m.category === g).map((m) => (
                  <tr key={m.product_id}>
                    <td><div className="flex items-center gap-3"><ProductThumb p={m} size={44} className="h-[44px] w-[44px]" /><div className="min-w-0"><div className="font-semibold">{m.product_name}</div>{m.description && <div className="max-w-[320px] truncate text-[12px] text-mist">{m.description}</div>}</div></div></td>
                    <td className="price">{egp(m.price)}</td>
                    <td className="price text-pink">{m.discount_amount > 0 ? `−${egp(m.discount_amount)}` : '—'}</td>
                    <td className="price">{egp(m.final_price)}</td>
                    <td><StatusChip status={m.is_available ? 'Available' : 'Sold out'} /></td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn-link mr-3" onClick={() => setForm({ open: true, initial: m })}>Edit</button>
                      <button className="btn-link mr-3" onClick={() => { setDisc(m); setDiscount(String(m.discount_amount)) }}>Discount</button>
                      <button className="btn-link" onClick={() => toggle(m)}>{m.is_available ? 'Sold out' : 'Make available'}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <Modal open={form.open} onClose={() => setForm({ open: false })} title={form.initial ? `Edit ${form.initial.product_name}` : 'New product'}>
        <ProductForm initial={form.initial} onDone={() => { setForm({ open: false }); reload() }} />
      </Modal>
      <Modal open={!!disc} onClose={() => setDisc(null)} title={`Discount on ${disc?.product_name || ''}`} eyebrow={disc ? `Price ${egp(disc.price)}` : ''}>
        <Input label="Discount amount (EGP)" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} hint="0 removes the discount. It must be less than the price." />
        {disc && Number(discount) >= 0 && <p className="mt-2 text-[13px] text-mist">Customers pay <span className="price text-ivory">{egp(Math.max(0, disc.price - Number(discount)))}</span></p>}
        <button className="btn-primary mt-4 w-full" disabled={busy} onClick={saveDiscount}>{busy && <Spinner />} Save discount</button>
      </Modal>
    </>
  )
}

function Performance() {
  const [range, setRange] = useState({ from: yearStart(), to: todayISO() })
  const { data, loading, error, reload } = useLoad(() => api.get<{
    sales: { product_id: number; product_name: string; units_sold: number; revenue_per_product: number }[]
    feedback: { avg_rating: number | null; number_of_feedbacks: number; five_star: number; four_star: number; three_star: number; two_star: number; one_star: number } | null
    reviews: Review[]
  }>('/api/partner/performance' + qs(range)), [range.from, range.to])
  const revenue = (data?.sales || []).reduce((s, x) => s + x.revenue_per_product, 0)
  const units = (data?.sales || []).reduce((s, x) => s + x.units_sold, 0)
  const maxRev = Math.max(0, ...(data?.sales || []).map((s) => s.revenue_per_product))
  const fb = data?.feedback
  const stars = fb ? [fb.five_star, fb.four_star, fb.three_star, fb.two_star, fb.one_star] : []
  return (
    <>
      <SectionTitle eyebrow="Sales report" title="Performance"><RangePicker from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} /></SectionTitle>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {loading && !data && <Spinner className="mt-4" />}
      {data && (
        <>
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            <Stat label="Revenue" value={egp(revenue)} tone="cyan" sub="delivered orders in range" />
            <Stat label="Units sold" value={units} />
            <Stat label="Average rating" value={rating(fb?.avg_rating)} sub={`${fb?.number_of_feedbacks ?? 0} reviews`} tone="amber" />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <section className="panel-flat p-5">
              <h3 className="eyebrow mb-3">Revenue by product</h3>
              {data.sales.length === 0 ? <Empty title="No sales in this period" /> : (
                <ul className="space-y-3">
                  {data.sales.map((s) => (
                    <li key={s.product_id}>
                      <div className="mb-1 flex justify-between text-[13px]"><span>{s.product_name} <span className="text-fog">· {s.units_sold} sold</span></span><span className="price">{egp(s.revenue_per_product)}</span></div>
                      <Bar value={s.revenue_per_product} max={maxRev} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="panel-flat p-5">
              <h3 className="eyebrow mb-3">Ratings</h3>
              {stars.map((n, i) => (
                <div key={i} className="mb-2 flex items-center gap-3 text-[12px]">
                  <span className="w-10 font-mono text-mist">{5 - i} ★</span>
                  <Bar value={n} max={Math.max(1, ...stars)} tone="amber" />
                  <span className="w-6 text-right font-mono text-mist">{n}</span>
                </div>
              ))}
              <h3 className="eyebrow mb-2 mt-5">Latest reviews</h3>
              {data.reviews.length === 0 ? <p className="text-[12.5px] text-mist">No reviews yet.</p> : data.reviews.slice(0, 5).map((r) => (
                <div key={r.feedback_id} className="border-t hairline py-2.5 first:border-0">
                  <div className="flex justify-between gap-2"><span className="text-[13px] font-semibold">{r.headline}</span><Stars value={r.rating} size={10} /></div>
                  {r.description && <p className="text-[12.5px] text-ivory-dim">{r.description}</p>}
                  <div className="text-[11px] text-fog">{r.reviewer} · {date(r.feedback_date)}</div>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  )
}

// Admin workspace: platform health, business approvals and suspensions, admins (Super Admin),
// customers / vouchers / blacklist, zones, insights and orders.
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { api, qs } from '../../lib/api'
import { useCity } from '../../store/city'
import { toast } from '../../store/toast'
import { Bar, DashShell, RangePicker } from '../../components/DashShell'
import { ChangePassword } from '../../components/ChangePassword'
import { Empty, ErrorNote, Input, Modal, SectionTitle, Select, Spinner, Stat, StatusChip, Tabs, confirmAction, useLoad } from '../../components/ui'
import { date, dateTime, egp, hours, rating, todayISO } from '../../lib/format'

interface Profile { admin_id: number; admin_name: string; role: 'Super Admin' | 'Zone Admin'; zone_id: number | null; zone_name: string | null }
interface Home {
  profile: Profile
  health: { active_businesses: number; available_riders: number; orders_today: number; avg_delivery_time_today: number | null; low_ratings_today: number } | null
  mismatches: Record<string, unknown>[]
  pending_count: number
  now: string
}

const yearStart = () => `${new Date().getFullYear()}-01-01`

async function act(p: Promise<{ message: string }>, done?: () => void) {
  try { const r = await p; toast.success(r.message); done?.(); return true }
  catch (e: any) { toast.error(e.message); return false }
}

export default function AdminApp() {
  const home = useLoad(() => api.get<Home>('/api/admin/home'), [])
  const p = home.data?.profile
  const sup = p?.role === 'Super Admin'
  return (
    <DashShell role={p?.role || 'Admin'} subtitle={p?.zone_name ? `Zone: ${p.zone_name}` : sup ? 'All zones' : undefined} nav={[
      { to: '/admin', label: 'Overview', end: true },
      { to: '/admin/businesses', label: 'Businesses', badge: home.data?.pending_count ? <span className="rounded-xs bg-amber px-1.5 font-mono text-[10.5px] text-night-950">{home.data.pending_count}</span> : null },
      { to: '/admin/orders', label: 'Orders' },
      { to: '/admin/customers', label: 'Customers & vouchers' },
      { to: '/admin/zones', label: 'Zones' },
      { to: '/admin/insights', label: 'Insights' },
      ...(sup ? [{ to: '/admin/admins', label: 'Admins' }] : []),
      { to: '/admin/password', label: 'Password' },
    ]}>
      {home.loading && !home.data && <Spinner className="h-6 w-6 text-cyan" />}
      {home.error && <ErrorNote message={home.error} onRetry={home.reload} />}
      {home.data && (
        <Routes>
          <Route index element={<Overview home={home.data} />} />
          <Route path="businesses" element={<Businesses sup={sup} onChange={home.reload} />} />
          <Route path="orders" element={<Orders />} />
          <Route path="customers" element={<Customers />} />
          <Route path="zones" element={<Zones />} />
          <Route path="insights" element={<Insights />} />
          {sup && <Route path="admins" element={<Admins />} />}
          <Route path="password" element={<><SectionTitle eyebrow="Security" title="Change password" className="mb-5" /><div className="panel-flat p-5"><ChangePassword /></div></>} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      )}
    </DashShell>
  )
}

// ---------------- Overview ----------------
function Overview({ home }: { home: Home }) {
  const h = home.health
  return (
    <>
      <SectionTitle eyebrow={`Platform pulse · ${dateTime(home.now)}`} title={`Good evening, ${home.profile.admin_name.split(' ')[0]}`} />
      <div className="mt-5 grid gap-2 sm:grid-cols-5">
        <Stat label="Active businesses" value={h?.active_businesses ?? 0} tone="cyan" />
        <Stat label="Riders available" value={h?.available_riders ?? 0} tone="mint" />
        <Stat label="Orders today" value={h?.orders_today ?? 0} />
        <Stat label="Avg. delivery today" value={h?.avg_delivery_time_today != null ? `${Math.round(h.avg_delivery_time_today)}m` : '—'} />
        <Stat label="Low ratings today" value={h?.low_ratings_today ?? 0} tone={h?.low_ratings_today ? 'coral' : 'ivory'} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="panel-flat p-5">
          <h3 className="eyebrow mb-2">Waiting for approval</h3>
          {home.pending_count > 0
            ? <p className="text-[14px]"><span className="font-mono text-[22px] text-amber">{home.pending_count}</span> {home.pending_count === 1 ? 'business is' : 'businesses are'} waiting. <Link className="btn-link" to="/admin/businesses">Review</Link></p>
            : <p className="text-[13px] text-mist">Nothing to review.</p>}
        </section>
        <section className={`panel-flat p-5 ${home.mismatches.length ? 'border-coral/40' : ''}`}>
          <h3 className="eyebrow mb-2">Order totals check</h3>
          {home.mismatches.length === 0 ? <p className="text-[13px] text-mint">Every order total matches its items, fees and discounts.</p> : (
            <>
              <p className="mb-2 text-[13px] text-coral">{home.mismatches.length} order totals do not reconcile:</p>
              <GenericTable rows={home.mismatches} />
            </>
          )}
        </section>
      </div>
    </>
  )
}

function GenericTable({ rows }: { rows: Record<string, unknown>[] }) {
  const cols = Object.keys(rows[0] || {})
  return (
    <div className="overflow-x-auto">
      <table className="table-clean">
        <thead><tr>{cols.map((c) => <th key={c}>{c.replace(/_/g, ' ')}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="font-mono text-[12px]">{String(r[c] ?? '—')}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

// ---------------- Businesses ----------------
interface BizRow { business_id: number; business_name: string; business_type: string; zone_name: string; partner_name: string; status: string; opening_hour: string; closing_hour: string; suspension_reason: string | null }

function Businesses({ sup, onChange }: { sup: boolean; onChange: () => void }) {
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const pending = useLoad(() => api.get<{ business_id: number; business_name: string; business_type: string; zone_name: string; partner_name: string }[]>('/api/admin/pending'), [])
  const list = useLoad(() => api.get<BizRow[]>('/api/admin/businesses' + qs({ status, type })), [status, type])
  const reloadCity = useCity((s) => s.load)
  const [suspend, setSuspend] = useState<BizRow | null>(null)
  const [reason, setReason] = useState('')
  const changed = () => { pending.reload(); list.reload(); onChange(); reloadCity(true) }

  async function decide(id: number, name: string, action: 'approve' | 'reject' | 'reinstate') {
    const copy = {
      approve: { title: `Approve ${name}?`, body: 'It becomes active and customers can order from it.', confirm: 'Approve', danger: false },
      reject: { title: `Reject ${name}?`, body: 'The partner’s registration is rejected and the business disappears from the city. This cannot be undone here.', confirm: 'Reject', danger: true },
      reinstate: { title: `Reinstate ${name}?`, body: 'It becomes active again and customers can order from it.', confirm: 'Reinstate', danger: false },
    }[action]
    if (!(await confirmAction(copy))) return
    act(api.post(`/api/admin/businesses/${id}/${action}`), changed)
  }
  async function doSuspend(e: FormEvent) {
    e.preventDefault()
    if (!suspend) return
    if (!reason.trim()) return toast.error('Give a reason for the suspension.')
    if (await act(api.post(`/api/admin/businesses/${suspend.business_id}/suspend`, { reason: reason.trim() }), changed)) { setSuspend(null); setReason('') }
  }

  return (
    <>
      <SectionTitle eyebrow="Partners" title="Businesses" />
      <section className="mt-5">
        <h3 className="eyebrow mb-2 text-amber">Waiting for approval</h3>
        {pending.data?.length === 0 && <p className="text-[13px] text-mist">No registrations waiting.</p>}
        <div className="grid gap-2">
          {(pending.data || []).map((b) => (
            <div key={b.business_id} className="panel-flat flex flex-wrap items-center gap-3 border-amber/30 px-4 py-3">
              <div className="flex-1"><div className="text-[14px] font-semibold">{b.business_name}</div><div className="text-[12px] text-mist">{b.business_type} · {b.zone_name} · by {b.partner_name}</div></div>
              <button className="btn-primary btn-sm" onClick={() => decide(b.business_id, b.business_name, 'approve')}>Approve</button>
              <button className="btn-danger btn-sm" onClick={() => decide(b.business_id, b.business_name, 'reject')}>Reject</button>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="eyebrow">All businesses</h3>
          <div className="flex gap-2">
            <select className="field h-9 py-1 text-[12.5px]" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">Any status</option>{['Active', 'Pending', 'Suspended', 'Rejected'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select className="field h-9 py-1 text-[12.5px]" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
              <option value="">Any type</option><option>Restaurant</option><option>Pharmacy</option>
            </select>
          </div>
        </div>
        {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
        <div className="panel-flat overflow-x-auto">
          <table className="table-clean">
            <thead><tr><th>Business</th><th>Zone</th><th>Partner</th><th>Hours</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {(list.data || []).map((b) => (
                <tr key={b.business_id}>
                  <td><div className="font-semibold">{b.business_name}</div><div className="text-[11.5px] text-mist">{b.business_type}</div></td>
                  <td>{b.zone_name}</td><td>{b.partner_name}</td>
                  <td className="font-mono text-[12px]">{hours(b.opening_hour, b.closing_hour)}</td>
                  <td><StatusChip status={b.status} />{b.suspension_reason && <div className="mt-0.5 max-w-[200px] truncate text-[11px] text-fog" title={b.suspension_reason}>{b.suspension_reason}</div>}</td>
                  <td className="whitespace-nowrap text-right">
                    {b.status === 'Active' && <button className="btn-link text-coral" onClick={() => { setSuspend(b); setReason('') }}>Suspend</button>}
                    {b.status === 'Suspended' && (sup ? <button className="btn-link" onClick={() => decide(b.business_id, b.business_name, 'reinstate')}>Reinstate</button> : <span className="text-[11.5px] text-fog">Super Admin reinstates</span>)}
                    {b.status === 'Pending' && <span className="text-[11.5px] text-fog">See above</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.loading && !list.data && <div className="p-4"><Spinner /></div>}
        </div>
      </section>
      <Modal open={!!suspend} onClose={() => setSuspend(null)} title={`Suspend ${suspend?.business_name || ''}`} eyebrow="Customers will not be able to order">
        <form onSubmit={doSuspend} className="grid gap-3">
          <Input label="Reason" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} hint="The partner sees this reason." />
          <button className="btn-danger">Suspend business</button>
        </form>
      </Modal>
    </>
  )
}

// ---------------- Orders ----------------
interface AdminOrder { order_id: number; order_date: string; status: string; zone_name: string; customer_name: string; number_of_suborders: number; discount_amount: number; total_amount: number; payment_method: string | null; refunded_amount: number }

function Orders() {
  const { data, error, loading, reload } = useLoad(() => api.get<AdminOrder[]>('/api/admin/orders'), [])
  const [open, setOpen] = useState<number | null>(null)
  const [status, setStatus] = useState('')
  const rows = (data || []).filter((o) => !status || o.status === status)
  return (
    <>
      <SectionTitle eyebrow="Operations" title="Orders">
        <select className="field h-9 py-1 text-[12.5px]" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>{['Placed', 'In Progress', 'Delivered', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </SectionTitle>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {loading && !data && <Spinner className="mt-4" />}
      <div className="panel-flat mt-5 overflow-x-auto">
        <table className="table-clean">
          <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Zone</th><th>Deliveries</th><th>Payment</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.order_id} className="cursor-pointer" onClick={() => setOpen(o.order_id)}>
                <td className="font-mono text-cyan">#{o.order_id}</td><td>{dateTime(o.order_date)}</td><td>{o.customer_name}</td><td>{o.zone_name}</td>
                <td className="font-mono">{o.number_of_suborders}</td><td>{o.payment_method || '—'}</td>
                <td className="price">{egp(o.total_amount)}{o.refunded_amount > 0 && <div className="text-[11px] text-mint">−{egp(o.refunded_amount)} refunded</div>}</td>
                <td><StatusChip status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && rows.length === 0 && <Empty title="No orders" />}
      </div>
      <Modal open={open != null} onClose={() => setOpen(null)} title={`Order #${open}`} width="max-w-2xl">{open != null && <OrderView id={open} />}</Modal>
    </>
  )
}

function OrderView({ id }: { id: number }) {
  const { data: o, error } = useLoad(() => api.get<AdminOrder & {
    suborders: { suborder_id: number; business_name: string; status: string; total_price: number; delivery_fee: number; rider_name: string | null; assigned_at: string | null; picked_up_at: string | null; delivered_at: string | null }[]
    items: { product_id: number; product_name: string; business_name: string; quantity: number; notes: string | null; line_total: number }[]
  }>(`/api/admin/orders/${id}`), [id])
  if (error) return <ErrorNote message={error} />
  if (!o) return <Spinner />
  return (
    <div className="space-y-4 text-[13px]">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-mist"><span>{o.customer_name}</span><span>{o.zone_name}</span><span>{dateTime(o.order_date)}</span><StatusChip status={o.status} /></div>
      {o.suborders.map((s) => (
        <div key={s.suborder_id} className="panel-flat px-4 py-3">
          <div className="flex justify-between"><b>{s.business_name}</b><StatusChip status={s.status} /></div>
          <div className="mt-1 text-[12px] text-mist">Rider {s.rider_name || '—'} · assigned {dateTime(s.assigned_at)} · picked up {dateTime(s.picked_up_at)} · delivered {dateTime(s.delivered_at)}</div>
          <ul className="mt-2">
            {o.items.filter((i) => i.business_name === s.business_name).map((i) => (
              <li key={i.product_id} className="flex justify-between py-0.5"><span>{i.quantity}× {i.product_name}{i.notes && <span className="text-fog"> · “{i.notes}”</span>}</span><span className="price">{egp(i.line_total)}</span></li>
            ))}
          </ul>
          <div className="mt-1 text-[12px] text-mist">Items {egp(s.total_price)} · delivery {egp(s.delivery_fee)}</div>
        </div>
      ))}
      <div className="flex justify-between border-t hairline pt-3 text-[15px] font-bold"><span>Total {o.discount_amount > 0 && <span className="text-[12px] font-normal text-pink">(voucher −{egp(o.discount_amount)})</span>}</span><span className="price text-cyan">{egp(o.total_amount)}</span></div>
    </div>
  )
}

// ---------------- Customers, vouchers, blacklist ----------------
interface Cust { customer_id: number; customer_name: string; username: string; email: string; account_status: string; active_zone: string | null }

function Customers() {
  const [tab, setTab] = useState<'customers' | 'vouchers' | 'blacklist'>('customers')
  const customers = useLoad(() => api.get<Cust[]>('/api/admin/customers'), [])
  const vouchers = useLoad(() => api.get<{ voucher_id: number; promo_code: string; customer_name: string | null; is_percentage: boolean; amount: number; expiry_date: string }[]>('/api/admin/vouchers'), [])
  const blacklist = useLoad(() => api.get<{ customer_id: number; customer_name: string; reason: string; blacklisted_by: string }[]>('/api/admin/blacklist'), [])
  const [q, setQ] = useState('')
  const [voucherFor, setVoucherFor] = useState<Cust | null>(null)
  const [blockFor, setBlockFor] = useState<Cust | null>(null)
  const [reason, setReason] = useState('')
  const [v, setV] = useState({ promo_code: '', is_percentage: false, amount: '', expiry_date: '' })
  const blocked = new Set((blacklist.data || []).map((b) => b.customer_id))
  const reloadAll = () => { customers.reload(); vouchers.reload(); blacklist.reload() }

  async function issue(e: FormEvent) {
    e.preventDefault()
    if (!voucherFor) return
    if (!v.promo_code.trim() || !(Number(v.amount) > 0) || !v.expiry_date) return toast.error('Fill in the code, an amount above 0 and the expiry date.')
    if (v.is_percentage && Number(v.amount) > 100) return toast.error('A percentage voucher cannot exceed 100%.')
    if (await act(api.post('/api/admin/vouchers', { customer_id: voucherFor.customer_id, promo_code: v.promo_code.trim(), is_percentage: v.is_percentage, amount: Number(v.amount), expiry_date: v.expiry_date }), reloadAll)) setVoucherFor(null)
  }
  async function block(e: FormEvent) {
    e.preventDefault()
    if (!blockFor) return
    if (!reason.trim()) return toast.error('Give a reason.')
    if (await act(api.post(`/api/admin/customers/${blockFor.customer_id}/blacklist`, { reason: reason.trim() }), reloadAll)) setBlockFor(null)
  }
  async function lift(id: number, name: string) {
    if (!(await confirmAction({ title: `Lift the blacklist for ${name}?`, body: 'They will be able to sign in and order again.', confirm: 'Lift blacklist' }))) return
    act(api.del(`/api/admin/customers/${id}/blacklist`), reloadAll)
  }

  const rows = (customers.data || []).filter((c) => !q || `${c.customer_name} ${c.username} ${c.email}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <SectionTitle eyebrow="People" title="Customers & vouchers">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'customers', label: 'Customers' }, { value: 'vouchers', label: 'Active vouchers' }, { value: 'blacklist', label: 'Blacklist' }]} />
      </SectionTitle>
      {tab === 'customers' && (
        <>
          <input className="field mt-5 max-w-sm" placeholder="Search name, username or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
          <div className="panel-flat mt-3 overflow-x-auto">
            <table className="table-clean">
              <thead><tr><th>Customer</th><th>Email</th><th>Zone</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.customer_id}>
                    <td><div className="font-semibold">{c.customer_name}</div><div className="font-mono text-[11.5px] text-mist">{c.username}</div></td>
                    <td>{c.email}</td><td>{c.active_zone || '—'}</td>
                    <td><StatusChip status={blocked.has(c.customer_id) ? 'Blacklisted' : c.account_status} /></td>
                    <td className="whitespace-nowrap text-right">
                      <button className="btn-link mr-3" onClick={() => { setVoucherFor(c); setV({ promo_code: '', is_percentage: false, amount: '', expiry_date: '' }) }}>Issue voucher</button>
                      {blocked.has(c.customer_id)
                        ? <button className="btn-link" onClick={() => lift(c.customer_id, c.customer_name)}>Lift blacklist</button>
                        : <button className="btn-link text-coral" onClick={() => { setBlockFor(c); setReason('') }}>Blacklist</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {customers.loading && !customers.data && <div className="p-4"><Spinner /></div>}
          </div>
        </>
      )}
      {tab === 'vouchers' && (
        <div className="panel-flat mt-5 overflow-x-auto">
          <table className="table-clean">
            <thead><tr><th>Code</th><th>Customer</th><th>Value</th><th>Expires</th></tr></thead>
            <tbody>{(vouchers.data || []).map((x) => (
              <tr key={x.voucher_id}><td className="font-mono text-amber">{x.promo_code}</td><td>{x.customer_name || '—'}</td><td className="font-mono">{x.is_percentage ? `${x.amount}%` : egp(x.amount)}</td><td>{date(x.expiry_date)}</td></tr>
            ))}</tbody>
          </table>
          {vouchers.data?.length === 0 && <Empty title="No active vouchers" />}
        </div>
      )}
      {tab === 'blacklist' && (
        <div className="panel-flat mt-5 overflow-x-auto">
          <table className="table-clean">
            <thead><tr><th>Customer</th><th>Reason</th><th>By</th><th /></tr></thead>
            <tbody>{(blacklist.data || []).map((b) => (
              <tr key={b.customer_id}><td className="font-semibold">{b.customer_name}</td><td>{b.reason}</td><td>{b.blacklisted_by}</td>
                <td className="text-right"><button className="btn-link" onClick={() => lift(b.customer_id, b.customer_name)}>Lift</button></td></tr>
            ))}</tbody>
          </table>
          {blacklist.data?.length === 0 && <Empty title="Nobody is blacklisted" />}
        </div>
      )}
      <Modal open={!!voucherFor} onClose={() => setVoucherFor(null)} title={`Voucher for ${voucherFor?.customer_name || ''}`}>
        <form onSubmit={issue} className="grid gap-3" noValidate>
          <Input label="Promo code" maxLength={30} value={v.promo_code} onChange={(e) => setV({ ...v, promo_code: e.target.value.toUpperCase() })} hint="Letters, digits, dashes and underscores" />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Type" value={v.is_percentage ? 'pct' : 'fixed'} onChange={(e) => setV({ ...v, is_percentage: e.target.value === 'pct' })}><option value="fixed">Fixed amount (EGP)</option><option value="pct">Percentage</option></Select>
            <Input label={v.is_percentage ? 'Percent off' : 'Amount off (EGP)'} type="number" min="0.01" step="0.01" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />
          </div>
          <Input label="Expires on" type="date" min={todayISO()} value={v.expiry_date} onChange={(e) => setV({ ...v, expiry_date: e.target.value })} />
          <button className="btn-primary">Issue voucher</button>
        </form>
      </Modal>
      <Modal open={!!blockFor} onClose={() => setBlockFor(null)} title={`Blacklist ${blockFor?.customer_name || ''}`} eyebrow="They will not be able to sign in">
        <form onSubmit={block} className="grid gap-3">
          <Input label="Reason" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="btn-danger">Blacklist customer</button>
        </form>
      </Modal>
    </>
  )
}

// ---------------- Zones ----------------
function Zones() {
  const { data, error, reload } = useLoad(() => api.get<{ zone_id: number; zone_name: string; delivery_fee: number; business_count: number; delivery_count: number; avg_tracking_time: number | null }[]>('/api/admin/zones'), [])
  const reloadCity = useCity((s) => s.load)
  const [create, setCreate] = useState(false)
  const [fee, setFee] = useState<{ id: number; name: string; value: string } | null>(null)
  const [nz, setNz] = useState({ zone_name: '', delivery_fee: '' })
  const changed = () => { reload(); reloadCity(true) }
  async function addZone(e: FormEvent) {
    e.preventDefault()
    if (!nz.zone_name.trim() || !(Number(nz.delivery_fee) >= 0) || nz.delivery_fee === '') return toast.error('Enter a name and a delivery fee.')
    if (await act(api.post('/api/admin/zones', { zone_name: nz.zone_name.trim(), delivery_fee: Number(nz.delivery_fee) }), changed)) { setCreate(false); setNz({ zone_name: '', delivery_fee: '' }) }
  }
  async function saveFee(e: FormEvent) {
    e.preventDefault()
    if (!fee) return
    if (await act(api.put(`/api/admin/zones/${fee.id}/fee`, { delivery_fee: Number(fee.value) }), changed)) setFee(null)
  }
  return (
    <>
      <SectionTitle eyebrow="Map" title="Zones"><button className="btn-primary btn-sm" onClick={() => setCreate(true)}>+ New zone</button></SectionTitle>
      <p className="mt-2 text-[13px] text-mist">Each zone is a district of the 3D city.</p>
      {error && <ErrorNote message={error} onRetry={reload} />}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {(data || []).map((z) => (
          <div key={z.zone_id} className="panel-flat p-4">
            <div className="display text-[26px] leading-none">{z.zone_name}</div>
            <dl className="mt-3 space-y-1 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-fog">Delivery fee</dt><dd className="price">{egp(z.delivery_fee)}</dd></div>
              <div className="flex justify-between"><dt className="text-fog">Businesses</dt><dd className="font-mono">{z.business_count}</dd></div>
              <div className="flex justify-between"><dt className="text-fog">Deliveries</dt><dd className="font-mono">{z.delivery_count}</dd></div>
              <div className="flex justify-between"><dt className="text-fog">Avg. trip</dt><dd className="font-mono">{z.avg_tracking_time != null ? `${Math.round(z.avg_tracking_time)}m` : '—'}</dd></div>
            </dl>
            <button className="btn-link mt-3" onClick={() => setFee({ id: z.zone_id, name: z.zone_name, value: String(z.delivery_fee) })}>Change fee</button>
          </div>
        ))}
      </div>
      <Modal open={create} onClose={() => setCreate(false)} title="New zone">
        <form onSubmit={addZone} className="grid gap-3">
          <Input label="Zone name" maxLength={50} value={nz.zone_name} onChange={(e) => setNz({ ...nz, zone_name: e.target.value })} />
          <Input label="Delivery fee (EGP)" type="number" min="0" step="0.01" value={nz.delivery_fee} onChange={(e) => setNz({ ...nz, delivery_fee: e.target.value })} />
          <button className="btn-primary">Create zone</button>
        </form>
      </Modal>
      <Modal open={!!fee} onClose={() => setFee(null)} title={`Delivery fee in ${fee?.name || ''}`}>
        <form onSubmit={saveFee} className="grid gap-3">
          <Input label="Delivery fee (EGP)" type="number" min="0" step="0.01" value={fee?.value || ''} onChange={(e) => setFee(fee && { ...fee, value: e.target.value })} />
          <button className="btn-primary">Save fee</button>
        </form>
      </Modal>
    </>
  )
}

// ---------------- Insights ----------------
function Insights() {
  const [tab, setTab] = useState<'zones' | 'revenue' | 'riders' | 'market'>('zones')
  const [range, setRange] = useState({ from: yearStart(), to: todayISO() })
  const [day, setDay] = useState(todayISO())
  return (
    <>
      <SectionTitle eyebrow="Reports" title="Insights">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'zones', label: 'Zones' }, { value: 'revenue', label: 'Daily revenue' }, { value: 'riders', label: 'Riders' }, { value: 'market', label: 'Market' }]} />
      </SectionTitle>
      <div className="mt-4 flex justify-end">
        {(tab === 'zones' || tab === 'riders') && <RangePicker from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} />}
        {tab === 'revenue' && <input type="date" className="field h-9 max-w-[180px] py-1 text-[12.5px]" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Day" />}
      </div>
      <div className="mt-3">
        {tab === 'zones' && <ZoneReport range={range} />}
        {tab === 'revenue' && <Revenue day={day} />}
        {tab === 'riders' && <Riders range={range} />}
        {tab === 'market' && <Market />}
      </div>
    </>
  )
}

function Loaded<T>({ state, children }: { state: { data: T | null; error: string | null; loading: boolean; reload: () => void }; children: (d: T) => ReactNode }) {
  if (state.error) return <ErrorNote message={state.error} onRetry={state.reload} />
  if (!state.data) return <Spinner />
  return <>{children(state.data)}</>
}

function ZoneReport({ range }: { range: { from: string; to: string } }) {
  const s = useLoad(() => api.get<{ zone_id: number; zone_name: string; delivery_fee: number; number_of_orders: number | null; avg_order_total: number | null; platform_commission: number | null; avg_tracking_time: number | null }[]>('/api/admin/zone-comparison' + qs(range)), [range.from, range.to])
  return (
    <Loaded state={s}>{(rows) => {
      const max = Math.max(0, ...rows.map((r) => r.platform_commission || 0))
      return (
        <div className="panel-flat overflow-x-auto">
          <table className="table-clean">
            <thead><tr><th>Zone</th><th>Orders</th><th>Avg. order</th><th>Avg. trip</th><th>Commission</th><th className="w-1/4" /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.zone_id}><td className="font-semibold">{r.zone_name}</td><td className="font-mono">{r.number_of_orders ?? 0}</td><td className="price">{egp(r.avg_order_total)}</td>
                <td className="font-mono">{r.avg_tracking_time != null ? `${Math.round(r.avg_tracking_time)}m` : '—'}</td><td className="price text-cyan">{egp(r.platform_commission ?? 0)}</td><td><Bar value={r.platform_commission || 0} max={max} /></td></tr>
            ))}</tbody>
          </table>
        </div>
      )
    }}</Loaded>
  )
}

function Revenue({ day }: { day: string }) {
  const s = useLoad(() => api.get<{ zone_name: string; business_type: string; number_of_suborders: number; gross_sales: number; delivery_fees: number; platform_commission: number }[]>('/api/admin/revenue' + qs({ date: day })), [day])
  return (
    <Loaded state={s}>{(rows) => rows.length === 0 ? <Empty title={`No revenue on ${date(day)}`}>Seeded orders are from September 2026; try a day then.</Empty> : (
      <>
        <div className="mb-3 grid gap-2 sm:grid-cols-3">
          <Stat label="Gross sales" value={egp(rows.reduce((a, r) => a + r.gross_sales, 0))} tone="cyan" />
          <Stat label="Delivery fees" value={egp(rows.reduce((a, r) => a + r.delivery_fees, 0))} />
          <Stat label="Commission" value={egp(rows.reduce((a, r) => a + r.platform_commission, 0))} tone="amber" />
        </div>
        <div className="panel-flat overflow-x-auto">
          <table className="table-clean">
            <thead><tr><th>Zone</th><th>Type</th><th>Deliveries</th><th>Gross</th><th>Fees</th><th>Commission</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{r.zone_name}</td><td>{r.business_type}</td><td className="font-mono">{r.number_of_suborders}</td><td className="price">{egp(r.gross_sales)}</td><td className="price">{egp(r.delivery_fees)}</td><td className="price text-amber">{egp(r.platform_commission)}</td></tr>)}</tbody>
          </table>
        </div>
      </>
    )}</Loaded>
  )
}

function Riders({ range }: { range: { from: string; to: string } }) {
  const s = useLoad(() => api.get<{ top: { rider_rank: number; rider_id: number; rider_name: string; completed_delivery_count: number }[]; all: { rider_id: number; rider_name: string; zone_name: string; completed_deliveries: number; avg_rating: number | null }[] }>('/api/admin/riders' + qs(range)), [range.from, range.to])
  return (
    <Loaded state={s}>{(d) => (
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section className="panel-flat p-5">
          <h3 className="eyebrow mb-3">Top riders in range</h3>
          {d.top.length === 0 ? <p className="text-[13px] text-mist">No completed deliveries.</p> : d.top.map((t) => (
            <div key={t.rider_id} className="mb-2.5">
              <div className="mb-1 flex justify-between text-[13px]"><span><span className="font-mono text-amber">#{t.rider_rank}</span> {t.rider_name}</span><span className="font-mono">{t.completed_delivery_count}</span></div>
              <Bar value={t.completed_delivery_count} max={d.top[0]?.completed_delivery_count || 1} tone="amber" />
            </div>
          ))}
        </section>
        <section className="panel-flat overflow-x-auto">
          <table className="table-clean">
            <thead><tr><th>Rider</th><th>Zone</th><th>Delivered</th><th>Rating</th></tr></thead>
            <tbody>{d.all.map((r) => <tr key={r.rider_id}><td>{r.rider_name}</td><td>{r.zone_name}</td><td className="font-mono">{r.completed_deliveries}</td><td className="font-mono">{rating(r.avg_rating)}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
    )}</Loaded>
  )
}

function Market() {
  const s = useLoad(() => api.get<{ top: { product_id: number; product_name: string; business_name: string; units_sold: number; total_revenue: number }[]; ratings: { business_id: number; business_name: string; avg_rating: number | null; ratings_count: number }[] }>('/api/admin/market'), [])
  return (
    <Loaded state={s}>{(d) => (
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel-flat p-5">
          <h3 className="eyebrow mb-3">Best-selling products</h3>
          {d.top.map((t) => (
            <div key={t.product_id} className="mb-2.5">
              <div className="mb-1 flex justify-between text-[13px]"><span>{t.product_name} <span className="text-fog">· {t.business_name}</span></span><span className="price">{egp(t.total_revenue)}</span></div>
              <Bar value={t.total_revenue} max={Math.max(...d.top.map((x) => x.total_revenue))} tone="violet" />
            </div>
          ))}
        </section>
        <section className="panel-flat p-5">
          <h3 className="eyebrow mb-3">Business ratings</h3>
          {d.ratings.map((r) => (
            <div key={r.business_id} className="mb-2.5">
              <div className="mb-1 flex justify-between text-[13px]"><span>{r.business_name}</span><span className="font-mono">{rating(r.avg_rating)} <span className="text-fog">({r.ratings_count})</span></span></div>
              <Bar value={r.avg_rating || 0} max={5} tone="amber" />
            </div>
          ))}
        </section>
      </div>
    )}</Loaded>
  )
}

// ---------------- Admins (Super Admin) ----------------
function Admins() {
  const { data, error, reload } = useLoad(() => api.get<{ admin_id: number; admin_name: string; username: string; role: string; zone_name: string | null }[]>('/api/admin/admins'), [])
  const zones = useCity((s) => s.zones)
  const [create, setCreate] = useState(false)
  const [assign, setAssign] = useState<{ id: number; name: string; zone: string } | null>(null)
  const empty = { first_name: '', middle_name: '', last_name: '', username: '', password: '', email: '', phone: '', role: 'Zone Admin', zone_id: '' }
  const [f, setF] = useState(empty)
  const [err, setErr] = useState<Record<string, string>>({})
  const bind = (k: keyof typeof empty) => ({ value: f[k], error: err[k], onChange: (e: any) => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: '' }) } })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!f.first_name.trim()) errs.first_name = 'Enter the first name.'
    if (!f.last_name.trim()) errs.last_name = 'Enter the last name.'
    if (!f.username.trim()) errs.username = 'Choose a username.'
    if (f.password.length < 6 || f.password.length > 30) errs.password = 'Use 6 to 30 characters.'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) errs.email = 'Enter a valid email.'
    if (!/^\d{11}$/.test(f.phone)) errs.phone = 'The phone number must have exactly 11 digits.'
    if (f.role === 'Zone Admin' && !f.zone_id) errs.zone_id = 'Choose the zone.'
    setErr(errs); if (Object.keys(errs).length) return
    try {
      const r = await api.post('/api/admin/admins', { ...f, middle_name: f.middle_name || null, zone_id: f.zone_id ? Number(f.zone_id) : null })
      toast.success(r.message); setCreate(false); setF(empty); reload()
    } catch (e: any) { e.field ? setErr({ [e.field]: e.message }) : toast.error(e.message) }
  }
  async function saveZone(e: FormEvent) {
    e.preventDefault()
    if (!assign?.zone) return toast.error('Choose a zone.')
    if (await act(api.post(`/api/admin/admins/${assign.id}/zone`, { zone_id: Number(assign.zone) }), reload)) setAssign(null)
  }
  return (
    <>
      <SectionTitle eyebrow="Super Admin" title="Admins"><button className="btn-primary btn-sm" onClick={() => setCreate(true)}>+ New admin</button></SectionTitle>
      {error && <ErrorNote message={error} onRetry={reload} />}
      <div className="panel-flat mt-5 overflow-x-auto">
        <table className="table-clean">
          <thead><tr><th>Admin</th><th>Role</th><th>Zone</th><th className="text-right" /></tr></thead>
          <tbody>{(data || []).map((a) => (
            <tr key={a.admin_id}><td><div className="font-semibold">{a.admin_name}</div><div className="font-mono text-[11.5px] text-mist">{a.username}</div></td><td>{a.role}</td><td>{a.zone_name || '—'}</td>
              <td className="text-right">{a.role === 'Zone Admin' && <button className="btn-link" onClick={() => setAssign({ id: a.admin_id, name: a.admin_name, zone: '' })}>Assign zone</button>}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <Modal open={create} onClose={() => setCreate(false)} title="New admin" width="max-w-xl">
        <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
          <Input label="First name" maxLength={30} {...bind('first_name')} />
          <Input label="Last name" maxLength={30} {...bind('last_name')} />
          <Input label="Middle name (optional)" maxLength={30} {...bind('middle_name')} />
          <Input label="Username" maxLength={30} autoComplete="off" {...bind('username')} />
          <Input label="Password" type="password" maxLength={30} autoComplete="new-password" {...bind('password')} />
          <Input label="Email" type="email" maxLength={100} {...bind('email')} />
          <Input label="Phone" inputMode="numeric" maxLength={11} {...bind('phone')} />
          <Select label="Role" {...bind('role')}><option>Zone Admin</option><option>Super Admin</option></Select>
          {f.role === 'Zone Admin' && <Select label="Zone" {...bind('zone_id')}><option value="">Choose a zone</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}</Select>}
          <div className="sm:col-span-2"><button className="btn-primary">Create admin</button></div>
        </form>
      </Modal>
      <Modal open={!!assign} onClose={() => setAssign(null)} title={`Zone for ${assign?.name || ''}`}>
        <form onSubmit={saveZone} className="grid gap-3">
          <Select label="Zone" value={assign?.zone || ''} onChange={(e) => setAssign(assign && { ...assign, zone: e.target.value })}>
            <option value="">Choose a zone</option>{zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}
          </Select>
          <button className="btn-primary">Assign zone</button>
        </form>
      </Modal>
    </>
  )
}

// Rider workspace: availability, active deliveries (pick up / deliver), earnings and ratings.
import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { api, qs } from '../../lib/api'
import { toast } from '../../store/toast'
import { DashShell, RangePicker } from '../../components/DashShell'
import { ChangePassword } from '../../components/ChangePassword'
import { Empty, ErrorNote, SectionTitle, Spinner, Stat, StatusChip, confirmAction, useLoad } from '../../components/ui'
import { dateTime, egp, rating, todayISO } from '../../lib/format'

interface Home {
  profile: { rider_id: number; rider_name: string; zone_name: string; vehicle_type: string; plate_no: string | null; is_available: boolean; account_status: string }
  deliveries: { delivery_id: number; order_id: number; suborder_id: number; business_name: string; customer_name: string; address_description: string; zone_name: string; status: string; assigned_at: string }[]
}

export default function RiderApp() {
  const home = useLoad(() => api.get<Home>('/api/rider/home'), [])
  const p = home.data?.profile
  return (
    <DashShell role="Rider" subtitle={p ? `${p.vehicle_type} · ${p.zone_name}` : undefined} nav={[
      { to: '/rider', label: 'Deliveries', end: true, badge: home.data?.deliveries.length ? <span className="rounded-xs bg-cyan px-1.5 font-mono text-[10.5px] text-night-950">{home.data.deliveries.length}</span> : null },
      { to: '/rider/performance', label: 'Earnings & rating' },
      { to: '/rider/password', label: 'Password' },
    ]}>
      {home.loading && !home.data && <Spinner className="h-6 w-6 text-cyan" />}
      {home.error && <ErrorNote message={home.error} onRetry={home.reload} />}
      {home.data && (
        <Routes>
          <Route index element={<Deliveries home={home.data} reload={home.reload} />} />
          <Route path="performance" element={<Performance />} />
          <Route path="password" element={<><SectionTitle eyebrow="Security" title="Change password" className="mb-5" /><div className="panel-flat p-5"><ChangePassword /></div></>} />
          <Route path="*" element={<Navigate to="/rider" replace />} />
        </Routes>
      )}
    </DashShell>
  )
}

function Deliveries({ home, reload }: { home: Home; reload: () => void }) {
  const p = home.profile
  const [busy, setBusy] = useState<number | null>(null)
  async function setAvailable(v: boolean) {
    setBusy(-1)
    try { const r = await api.post('/api/rider/availability', { is_available: v }); toast.success(r.message); reload() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(null) }
  }
  async function step(d: Home['deliveries'][number]) {
    const action = d.status === 'Assigned' ? 'picked-up' : 'delivered'
    if (action === 'delivered' && !(await confirmAction({ title: `Mark order #${d.order_id} delivered?`, body: <>Confirm that {d.customer_name} received the order from {d.business_name}. This cannot be undone.</>, confirm: 'Delivered' }))) return
    setBusy(d.delivery_id)
    try { const r = await api.post(`/api/rider/deliveries/${d.delivery_id}/${action}`); toast.success(r.message); reload() }
    catch (e: any) { toast.error(e.message) } finally { setBusy(null) }
  }
  return (
    <>
      <SectionTitle eyebrow={`${p.zone_name} · ${p.plate_no || p.vehicle_type}`} title={`Good evening, ${p.rider_name.split(' ')[0]}`}>
        <button onClick={() => setAvailable(!p.is_available)} disabled={busy === -1}
          className={`flex items-center gap-2.5 rounded-sm border px-3.5 py-2 text-[13px] font-semibold transition-colors ${p.is_available ? 'border-mint/50 bg-mint/[0.07] text-mint' : 'border-slate-line text-mist'}`}
          role="switch" aria-checked={p.is_available}>
          <span className={`relative h-4 w-7 rounded-full ${p.is_available ? 'bg-mint/60' : 'bg-night-700'}`}>
            <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-ivory transition-all ${p.is_available ? 'left-3.5' : 'left-0.5'}`} />
          </span>
          {p.is_available ? 'Available for new deliveries' : 'Not taking deliveries'}
        </button>
      </SectionTitle>
      {p.account_status !== 'Active' && <div className="mt-4 rounded-sm border border-coral/40 bg-coral/[0.06] px-4 py-2.5 text-[13px] text-coral">Your account is {p.account_status.toLowerCase()}.</div>}
      <h3 className="eyebrow mb-2 mt-6">Active deliveries</h3>
      {home.deliveries.length === 0 ? <Empty title="No active deliveries">New orders in {p.zone_name} are assigned to available riders automatically.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {home.deliveries.map((d) => (
            <article key={d.delivery_id} className={`panel-flat p-5 ${d.status === 'Picked Up' ? 'border-amber/40' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[12px] text-mist">Order #{d.order_id} · delivery {d.delivery_id}</span>
                <StatusChip status={d.status} />
              </div>
              <ol className="mt-4 space-y-3">
                <li className="flex gap-3">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${d.status === 'Assigned' ? 'bg-cyan shadow-[0_0_10px_var(--color-cyan)]' : 'bg-fog'}`} />
                  <div><div className="text-[11px] text-fog">Pick up from</div><div className="text-[14.5px] font-semibold">{d.business_name}</div></div>
                </li>
                <li className="flex gap-3">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${d.status === 'Picked Up' ? 'bg-amber shadow-[0_0_10px_var(--color-amber)]' : 'bg-fog'}`} />
                  <div><div className="text-[11px] text-fog">Deliver to {d.customer_name}</div><div className="text-[14.5px] font-semibold">{d.address_description}</div><div className="text-[12px] text-mist">{d.zone_name}</div></div>
                </li>
              </ol>
              <div className="mt-4 flex items-center justify-between border-t hairline pt-3">
                <span className="text-[11.5px] text-fog">Assigned {dateTime(d.assigned_at)}</span>
                <button className={d.status === 'Assigned' ? 'btn-primary btn-sm' : 'btn-amber btn-sm'} disabled={busy === d.delivery_id} onClick={() => step(d)}>
                  {busy === d.delivery_id && <Spinner className="h-3 w-3" />}{d.status === 'Assigned' ? 'Picked up' : 'Delivered'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}

function Performance() {
  const [range, setRange] = useState({ from: `${new Date().getFullYear()}-01-01`, to: todayISO() })
  const { data, loading, error, reload } = useLoad(() => api.get<{
    earnings: { completed_deliveries: number; total_delivery_fees: number; total_earnings: number } | null
    rating: { avg_rating: number | null; ratings_count: number } | null
    history: { delivery_id: number; order_id: number; business_name: string; status: string; assigned_at: string; picked_up_at: string | null; delivered_at: string | null; tracking_time: number | null }[]
    avg_tracking_time: number | null
  }>('/api/rider/performance' + qs(range)), [range.from, range.to])
  return (
    <>
      <SectionTitle eyebrow="Your numbers" title="Earnings & rating"><RangePicker from={range.from} to={range.to} onChange={(from, to) => setRange({ from, to })} /></SectionTitle>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {loading && !data && <Spinner className="mt-4" />}
      {data && (
        <>
          <div className="mt-5 grid gap-2 sm:grid-cols-4">
            <Stat label="Earnings" value={egp(data.earnings?.total_earnings ?? 0)} tone="mint" sub={`of ${egp(data.earnings?.total_delivery_fees ?? 0)} in delivery fees`} />
            <Stat label="Delivered" value={data.earnings?.completed_deliveries ?? 0} />
            <Stat label="Rating" value={rating(data.rating?.avg_rating)} tone="amber" sub={`${data.rating?.ratings_count ?? 0} ratings`} />
            <Stat label="Avg. trip" value={data.avg_tracking_time != null ? `${Math.round(data.avg_tracking_time)}m` : '—'} sub="pick-up to door" tone="cyan" />
          </div>
          <section className="panel-flat mt-4 overflow-x-auto">
            <table className="table-clean">
              <thead><tr><th>Delivery</th><th>From</th><th>Assigned</th><th>Delivered</th><th>Trip</th><th>Status</th></tr></thead>
              <tbody>
                {data.history.length === 0 && <tr><td colSpan={6} className="text-mist">No deliveries in this period.</td></tr>}
                {data.history.map((h) => (
                  <tr key={h.delivery_id}>
                    <td className="font-mono text-mist">#{h.order_id}/{h.delivery_id}</td>
                    <td>{h.business_name}</td>
                    <td>{dateTime(h.assigned_at)}</td>
                    <td>{dateTime(h.delivered_at)}</td>
                    <td className="font-mono">{h.tracking_time != null ? `${h.tracking_time}m` : '—'}</td>
                    <td><StatusChip status={h.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  )
}

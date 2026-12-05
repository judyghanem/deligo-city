// Order history (My_Order_History) with a live ETA for orders on the way.
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { OverlayPage } from '../../components/Overlay'
import { Empty, ErrorNote, Spinner, StatusChip, useLoad } from '../../components/ui'
import { dateTime, egp, time } from '../../lib/format'

export interface OrderRow {
  order_id: number; order_date: string; zone_name: string; status: string; number_of_suborders: number
  discount_amount: number; total_amount: number; payment_method: string | null; refunded_amount: number; eta: string | null
}

export default function Orders() {
  const { data, error, loading, reload } = useLoad(() => api.get<OrderRow[]>('/api/customer/orders'), [])
  const active = (data || []).filter((o) => o.status === 'Placed' || o.status === 'In Progress')
  const past = (data || []).filter((o) => !(o.status === 'Placed' || o.status === 'In Progress'))
  return (
    <OverlayPage>
      <div className="eyebrow">Your orders</div>
      <h1 className="display mt-1 text-[44px] leading-none">Order history</h1>
      {loading && !data && <div className="flex h-40 items-center justify-center"><Spinner className="h-6 w-6 text-cyan" /></div>}
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {data && data.length === 0 && <Empty title="No orders yet"><Link to="/city" className="btn-link">Walk the street and pick a place</Link></Empty>}
      {active.length > 0 && (
        <section className="mt-6">
          <h2 className="eyebrow mb-2 text-cyan">On the way</h2>
          <div className="grid gap-2">{active.map((o) => <OrderLink key={o.order_id} o={o} />)}</div>
        </section>
      )}
      {past.length > 0 && (
        <section className="mt-6">
          <h2 className="eyebrow mb-2">Earlier</h2>
          <div className="grid gap-2">{past.map((o) => <OrderLink key={o.order_id} o={o} />)}</div>
        </section>
      )}
    </OverlayPage>
  )
}

function OrderLink({ o }: { o: OrderRow }) {
  return (
    <Link to={`/city/orders/${o.order_id}`} className="panel-flat flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3.5 transition-colors hover:border-cyan/40">
      <div className="font-mono text-[13px] text-mist">#{o.order_id}</div>
      <div className="min-w-[160px] flex-1">
        <div className="text-[14px] font-semibold">{dateTime(o.order_date)}</div>
        <div className="text-[12px] text-mist">{o.number_of_suborders} {o.number_of_suborders === 1 ? 'delivery' : 'deliveries'} · {o.zone_name} · {o.payment_method || '—'}</div>
      </div>
      {o.eta && <div className="text-[12px] text-cyan">Arriving ~{time(o.eta)}</div>}
      <StatusChip status={o.status} />
      <div className="price w-28 text-right text-[14px]">{egp(o.total_amount)}{o.refunded_amount > 0 && <div className="text-[11px] text-mint">refunded {egp(o.refunded_amount)}</div>}</div>
    </Link>
  )
}

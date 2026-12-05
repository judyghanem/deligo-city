// Customer account: profile and wallet, addresses, cards, vouchers, favorites and recommendations.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ProductThumb } from '../../components/BusinessCard'
import { api } from '../../lib/api'
import type { Address, Card, CustomerProfile, Voucher } from '../../lib/types'
import { useCustomer } from '../../store/customer'
import { toast } from '../../store/toast'
import { OverlayPage } from '../../components/Overlay'
import { ChangePassword } from '../../components/ChangePassword'
import { Empty, ErrorNote, Modal, Spinner, Stat, Tabs, confirmAction, useLoad } from '../../components/ui'
import { date, egp } from '../../lib/format'
import { AddCardForm, AddressForm } from './forms'

interface Home {
  profile: CustomerProfile
  vouchers: Voucher[]
  favorites: { product_id: number; product_name: string; business_name: string; is_orderable: number }[]
  recommended: { product_id: number; product_name: string; business_name: string; category: string; final_price: number }[]
  favorite_businesses: { business_id: number; business_name: string; zone_name: string; status: string }[]
}

type Tab = 'addresses' | 'cards' | 'vouchers' | 'favorites' | 'security'

export default function Account() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>((['addresses', 'cards', 'vouchers', 'favorites', 'security'].includes(params.get('tab') || '') ? params.get('tab') : 'addresses') as Tab)
  const home = useLoad(() => api.get<Home>('/api/customer/home'), [])
  const p = home.data?.profile
  return (
    <OverlayPage>
      <div className="eyebrow">Your account</div>
      <h1 className="display mt-1 text-[44px] leading-none">{p?.customer_name || 'Account'}</h1>
      {home.error && <div className="mt-4"><ErrorNote message={home.error} onRetry={home.reload} /></div>}
      {p && (
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          <Stat label="Wallet" value={egp(p.wallet_balance)} tone="amber" />
          <Stat label="Delivering to" value={<span className="text-[17px]">{p.active_zone || '—'}</span>} sub={p.active_address || 'Add an address below'} />
          <Stat label="Unused vouchers" value={home.data!.vouchers.length} tone="cyan" />
        </div>
      )}
      <div className="mt-6">
        <Tabs value={tab} onChange={setTab} items={[
          { value: 'addresses', label: 'Addresses' }, { value: 'cards', label: 'Cards' }, { value: 'vouchers', label: 'Vouchers' },
          { value: 'favorites', label: 'Favorites' }, { value: 'security', label: 'Password' },
        ]} />
      </div>
      <div className="mt-4">
        {tab === 'addresses' && <Addresses onChange={home.reload} />}
        {tab === 'cards' && <Cards />}
        {tab === 'vouchers' && home.data && <Vouchers list={home.data.vouchers} />}
        {tab === 'favorites' && home.data && <Favorites home={home.data} />}
        {tab === 'security' && <div className="panel-flat p-5"><ChangePassword /></div>}
      </div>
    </OverlayPage>
  )
}

function Addresses({ onChange }: { onChange: () => void }) {
  const { data, loading, error, reload } = useLoad(() => api.get<Address[]>('/api/customer/addresses'), [])
  const refresh = useCustomer((s) => s.refresh)
  const [form, setForm] = useState<{ open: boolean; initial?: Address }>({ open: false })
  const changed = () => { reload(); refresh(); onChange() }

  async function activate(a: Address) {
    try { const r = await api.post(`/api/customer/addresses/${a.address_id}/activate`); toast.success(r.message); changed() }
    catch (e: any) { toast.error(e.message) }
  }
  async function remove(a: Address) {
    const ok = await confirmAction({ title: 'Delete this address?', danger: true, confirm: 'Delete address', body: <>“{a.description}” in {a.zone_name} will be removed from your account. This cannot be undone.</> })
    if (!ok) return
    try { const r = await api.del(`/api/customer/addresses/${a.address_id}`); toast.success(r.message); changed() }
    catch (e: any) { toast.error(e.message) }
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] text-mist">Your active address decides which district delivers to you.</p>
        <button className="btn-primary btn-sm" onClick={() => setForm({ open: true })}>+ Add address</button>
      </div>
      {loading && !data && <Spinner />}
      {error && <ErrorNote message={error} onRetry={reload} />}
      {data?.length === 0 && <Empty title="No addresses yet">Add one to start ordering.</Empty>}
      <div className="grid gap-2">
        {(data || []).map((a) => (
          <div key={a.address_id} className={`panel-flat flex flex-wrap items-center gap-3 px-4 py-3 ${a.is_active ? 'border-cyan/40' : ''}`}>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">{a.description}</div>
              <div className="text-[12px] text-mist">{a.zone_name}</div>
            </div>
            {a.is_active ? <span className="chip border-cyan/40 text-cyan">Active</span>
              : <button className="btn-ghost btn-sm" onClick={() => activate(a)}>Deliver here</button>}
            <button className="btn-ghost btn-sm" onClick={() => setForm({ open: true, initial: a })}>Edit</button>
            <button className="btn-danger btn-sm" onClick={() => remove(a)}>Delete</button>
          </div>
        ))}
      </div>
      <Modal open={form.open} onClose={() => setForm({ open: false })} title={form.initial ? 'Edit address' : 'New address'}>
        <AddressForm initial={form.initial} onDone={() => { setForm({ open: false }); changed() }} />
      </Modal>
    </section>
  )
}

function Cards() {
  const { data, loading, error, reload } = useLoad(() => api.get<Card[]>('/api/customer/cards'), [])
  const [open, setOpen] = useState(false)
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] text-mist">Only the last four digits are ever shown.</p>
        <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>+ Add card</button>
      </div>
      {loading && !data && <Spinner />}
      {error && <ErrorNote message={error} onRetry={reload} />}
      {data?.length === 0 && <Empty title="No saved cards" />}
      <div className="grid gap-2 sm:grid-cols-2">
        {(data || []).map((c) => (
          <div key={c.card_id} className="panel-flat relative overflow-hidden px-5 py-4">
            <div className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-violet/20 blur-2xl" />
            <div className="font-mono text-[17px] tracking-[0.2em]">•••• •••• •••• {c.last_four_digits}</div>
            <div className="mt-3 flex justify-between text-[12px] text-mist"><span>{c.card_holder_name}</span><span>exp {date(c.expiration_date)}</span></div>
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a card"><AddCardForm onDone={() => { setOpen(false); reload() }} /></Modal>
    </section>
  )
}

function Vouchers({ list }: { list: Voucher[] }) {
  if (list.length === 0) return <Empty title="No unused vouchers">Vouchers issued to you by DeliGo appear here.</Empty>
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {list.map((v) => (
        <div key={v.voucher_id} className="panel-flat flex items-center gap-4 border-dashed px-5 py-4">
          <div className="font-mono text-[22px] font-bold text-amber">{v.is_percentage ? `${v.amount}%` : egp(v.amount)}</div>
          <div className="flex-1">
            <div className="font-mono text-[13px] tracking-wider">{v.promo_code}</div>
            <div className="text-[11.5px] text-mist">Valid until {date(v.expiry_date)} · choose it at checkout</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function Favorites({ home }: { home: Home }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section>
        <h3 className="eyebrow mb-2">Favorite places</h3>
        {home.favorite_businesses.length === 0 ? <Empty title="None yet">Tap the heart on a business page.</Empty> : (
          <div className="grid gap-1.5">
            {home.favorite_businesses.map((b) => (
              <Link key={b.business_id} to={`/b/${b.business_id}`} className="panel-flat flex justify-between px-4 py-2.5 hover:border-cyan/40">
                <span className="text-[13.5px] font-semibold">{b.business_name}</span><span className="text-[12px] text-mist">{b.zone_name}</span>
              </Link>
            ))}
          </div>
        )}
        <h3 className="eyebrow mb-2 mt-5">Favorite items</h3>
        {home.favorites.length === 0 ? <Empty title="None yet" /> : (
          <div className="grid gap-1.5">
            {home.favorites.map((f) => (
              <div key={f.product_id} className="panel-flat flex items-center gap-3 px-3 py-2.5">
                <ProductThumb p={f} size={44} className="h-[44px] w-[44px]" />
                <span className="flex-1 text-[13.5px]">{f.product_name} <span className="text-mist">· {f.business_name}</span></span>
                {!f.is_orderable && <span className="text-[11.5px] text-fog">unavailable</span>}
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h3 className="eyebrow mb-2 text-gold">Recommended for you</h3>
        {home.recommended.length === 0 ? <Empty title="Order a few times and we will suggest more" /> : (
          <div className="grid gap-1.5">
            {home.recommended.map((r) => (
              <div key={r.product_id} className="panel-flat flex items-center gap-3 px-3 py-2.5">
                <ProductThumb p={r} size={44} className="h-[44px] w-[44px]" />
                <span className="flex-1"><span className="text-[13.5px] font-semibold">{r.product_name}</span><span className="block text-[11.5px] text-mist">{r.business_name} · {r.category}</span></span>
                <span className="price text-[13px]">{egp(r.final_price)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

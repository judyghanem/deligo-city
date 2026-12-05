// Small forms shared by checkout and the account page.
import { useState, type FormEvent } from 'react'
import { api } from '../../lib/api'
import { useCity } from '../../store/city'
import { toast } from '../../store/toast'
import { Input, Select, Spinner } from '../../components/ui'
import type { Address } from '../../lib/types'

/** Add_Card. The full number goes to SQL once; only the last four digits ever come back. */
export function AddCardForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ card_no: '', card_holder_name: '', expiration_date: '' })
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = f.card_no.replace(/\s/g, '')
    const errs: Record<string, string> = {}
    if (!/^\d{16}$/.test(n)) errs.card_no = 'The card number must have exactly 16 digits.'
    if (!f.card_holder_name.trim()) errs.card_holder_name = 'Enter the name on the card.'
    if (!f.expiration_date) errs.expiration_date = 'Choose the expiry date.'
    setErr(errs); if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const r = await api.post('/api/customer/cards', { ...f, card_no: n, card_holder_name: f.card_holder_name.trim() })
      toast.success(r.message); onDone()
    } catch (e: any) { e.field ? setErr({ [e.field]: e.message }) : toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <Input label="Card number" inputMode="numeric" autoComplete="off" placeholder="16 digits" maxLength={19} value={f.card_no}
        onChange={(e) => setF({ ...f, card_no: e.target.value.replace(/[^\d ]/g, '') })} error={err.card_no}
        hint="This is a course project: use a made-up test number, never a real card." />
      <Input label="Name on card" value={f.card_holder_name} onChange={(e) => setF({ ...f, card_holder_name: e.target.value })} error={err.card_holder_name} maxLength={100} />
      <Input label="Expiry date" type="date" value={f.expiration_date} onChange={(e) => setF({ ...f, expiration_date: e.target.value })} error={err.expiration_date} />
      <button className="btn-primary mt-1" disabled={busy}>{busy && <Spinner />} Save card</button>
    </form>
  )
}

/** Add_Customer_Address / Update_Delete_Customer_Address ('Update'). */
export function AddressForm({ initial, onDone }: { initial?: Address; onDone: () => void }) {
  const zones = useCity((s) => s.zones)
  const [description, setDescription] = useState(initial?.description || '')
  const [zone, setZone] = useState<number | ''>(initial?.zone_id ?? '')
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!description.trim()) errs.description = 'Enter the street and building.'
    if (zone === '') errs.zone_id = 'Choose the zone.'
    setErr(errs); if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const body = { description: description.trim(), zone_id: zone }
      const r = initial ? await api.put(`/api/customer/addresses/${initial.address_id}`, body) : await api.post('/api/customer/addresses', body)
      toast.success(r.message); onDone()
    } catch (e: any) { e.field ? setErr({ [e.field]: e.message }) : toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <Input label="Address" placeholder="Street 9, Building 12, Apt 4" value={description} maxLength={150} onChange={(e) => setDescription(e.target.value)} error={err.description} />
      <Select label="Zone" value={zone} onChange={(e) => setZone(e.target.value ? Number(e.target.value) : '')} error={err.zone_id}>
        <option value="">Choose a zone</option>
        {zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}
      </Select>
      <button className="btn-primary mt-1" disabled={busy}>{busy && <Spinner />} {initial ? 'Save address' : 'Add address'}</button>
    </form>
  )
}

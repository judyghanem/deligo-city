// Change_Password, available to every role.
import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { toast } from '../store/toast'
import { Input, Spinner } from './ui'

export function ChangePassword() {
  const [f, setF] = useState({ old_password: '', new_password: '', new_password_repeat: '' })
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!f.old_password) errs.old_password = 'Enter your current password.'
    if (f.new_password.length < 6 || f.new_password.length > 30) errs.new_password = 'Use 6 to 30 characters.'
    if (f.new_password !== f.new_password_repeat) errs.new_password_repeat = 'The two new passwords do not match.'
    setErr(errs); if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const r = await api.post('/api/auth/password', f)
      toast.success(r.message)
      setF({ old_password: '', new_password: '', new_password_repeat: '' })
    } catch (e: any) { e.field ? setErr({ [e.field]: e.message }) : toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="grid max-w-sm gap-3" noValidate>
      <Input label="Current password" type="password" autoComplete="current-password" value={f.old_password} onChange={(e) => setF({ ...f, old_password: e.target.value })} error={err.old_password} />
      <Input label="New password" type="password" autoComplete="new-password" maxLength={30} value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} error={err.new_password} hint="6 to 30 characters" />
      <Input label="Repeat new password" type="password" autoComplete="new-password" maxLength={30} value={f.new_password_repeat} onChange={(e) => setF({ ...f, new_password_repeat: e.target.value })} error={err.new_password_repeat} />
      <button className="btn-primary justify-self-start" disabled={busy}>{busy && <Spinner />} Change password</button>
    </form>
  )
}

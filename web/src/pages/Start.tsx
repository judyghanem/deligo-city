import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Wordmark } from '../components/brand'
import { Input, Select, Spinner, Tabs, ErrorNote } from '../components/ui'
import { useSession, HOME_OF } from '../store/session'
import { useCity } from '../store/city'
import { HERO_PHOTO } from '../lib/photos'
import { api } from '../lib/api'
import type { Role } from '../lib/types'
import { toast } from '../store/toast'

const ROLE_LABEL: Record<Role, string> = { customer: 'Customer', partner: 'Partner', rider: 'Rider', admin: 'Admin' }
const ROLE_BLURB: Record<Role, string> = {
  customer: 'Order food and pharmacy essentials to your door.',
  partner: 'Run your restaurant or pharmacy and its menu.',
  rider: 'Pick up, deliver and track your earnings.',
  admin: 'Govern the platform and read its pulse.',
}

export default function Start({ serverDown }: { serverDown: boolean }) {
  const user = useSession((s) => s.user)
  const navigate = useNavigate()
  const location = useLocation() as { state?: { need?: Role; from?: string; mode?: 'login' | 'register' } }
  const [mode, setMode] = useState<'login' | 'register'>(location.state?.mode === 'register' && location.state?.need !== 'admin' ? 'register' : 'login')
  const [role, setRole] = useState<Role>(location.state?.need || 'customer')

  useEffect(() => {
    if (!user) return
    const from = location.state?.from
    navigate(user.role === 'customer' && from && from !== '/signin' ? from : HOME_OF[user.role], { replace: true })
  }, [user, navigate, location.state])

  const canRegister = role !== 'admin'
  return (
    <div className="relative min-h-full bg-night-900">
      <div className="mx-auto grid min-h-full max-w-[1180px] grid-cols-1 gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_440px] lg:items-center lg:py-12">
        <section className="relative hidden overflow-hidden rounded-md border border-white/[0.06] lg:block lg:h-[620px]">
          <img src={HERO_PHOTO(1200)} alt="A café terrace lit up at night" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-night-950 via-night-950/50 to-night-950/10" />
          <div className="absolute inset-x-0 bottom-0 p-8">
            <Link to="/"><Wordmark /></Link>
            <h1 className="display mt-5 text-[52px] leading-[0.95] text-ivory">Dinner from Cairo’s best kitchens, <span className="italic text-amber">at your door.</span></h1>
            <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-ivory-dim">Restaurants and pharmacies across your district, with live order tracking from kitchen to door.</p>
          </div>
        </section>

        <section className="anim-fade-up">
          <div className="mb-6 flex items-center justify-between lg:hidden"><Link to="/"><Wordmark /></Link></div>
          <Link to="/" className="btn-link mb-4">← Back to restaurants</Link>
          <div className="panel p-6">
            <Tabs value={mode} onChange={(v) => { setMode(v); if (v === 'register' && role === 'admin') setRole('customer') }}
              items={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'Create account' }]} />
            <div className="mt-5 grid grid-cols-4 gap-1" role="radiogroup" aria-label="Account type">
              {(['customer', 'partner', 'rider', 'admin'] as Role[]).map((r) => {
                const disabled = mode === 'register' && r === 'admin'
                return (
                  <button key={r} role="radio" aria-checked={role === r} disabled={disabled} onClick={() => setRole(r)}
                    className={`rounded-xs border px-2 py-2 text-[12px] font-semibold transition-colors disabled:opacity-30 ${role === r ? 'border-cyan/60 bg-cyan/[0.08] text-ivory' : 'border-slate-line text-mist hover:text-ivory'}`}>
                    {ROLE_LABEL[r]}
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[12.5px] text-mist">{ROLE_BLURB[role]}</p>
            <div className="mt-5">
              {mode === 'login' || !canRegister
                ? <LoginForm role={role} />
                : <RegisterForm role={role as Exclude<Role, 'admin'>} onDone={() => setMode('login')} />}
            </div>
          </div>
          {serverDown && <div className="mt-4"><ErrorNote message="The DeliGo server is not answering right now. Reload the page in a minute." onRetry={() => window.location.reload()} /></div>}
        </section>
      </div>
    </div>
  )
}

function LoginForm({ role }: { role: Role }) {
  const login = useSession((s) => s.login)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!username.trim() || !password) { setError('Enter your username and password.'); return }
    setBusy(true); setError(null)
    try {
      const u = await login(role, username.trim(), password)
      toast.success(`Welcome back, ${u.name.split(' ')[0]}.`)
      /* Start redirects once the session is set */ void u.role
    } catch (err: any) {
      setError(err.message)
    } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="space-y-3.5" noValidate>
      <Input label="Username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={30} />
      <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={30} />
      {error && <div className="text-[13px] text-coral" role="alert">{error}</div>}
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy && <Spinner />} Sign in as {ROLE_LABEL[role].toLowerCase()}</button>
    </form>
  )
}

type Errors = Record<string, string>

function validatePerson(f: Record<string, string>): Errors {
  const e: Errors = {}
  if (!f.first_name.trim()) e.first_name = 'Enter your first name.'
  if (!f.last_name.trim()) e.last_name = 'Enter your last name.'
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(f.username.trim())) e.username = '3–30 letters, digits, dots, dashes or underscores.'
  if (f.password.length < 6 || f.password.length > 30) e.password = 'Use 6 to 30 characters.'
  if (f.password !== f.confirm) e.confirm = 'The passwords do not match.'
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid e-mail address.'
  if (!/^\d{11}$/.test(f.phone.trim())) e.phone = 'The phone number must have exactly 11 digits.'
  if (f.dob && f.dob > new Date().toISOString().slice(0, 10)) e.dob = 'The birth date cannot be in the future.'
  return e
}

function RegisterForm({ role, onDone }: { role: Exclude<Role, 'admin'>; onDone: () => void }) {
  const zones = useCity((s) => s.zones)
  const [f, setF] = useState<Record<string, string>>({
    first_name: '', middle_name: '', last_name: '', username: '', password: '', confirm: '', email: '', phone: '', dob: '',
    vehicle_type: 'Motorcycle', plate_no: '', license_no: '', zone_id: '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const set = (k: string) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const errs = validatePerson(f)
    if (role === 'rider') {
      if (!f.vehicle_type) errs.vehicle_type = 'Choose your vehicle.'
      if (!f.plate_no.trim()) errs.plate_no = 'Enter your plate number.'
      if (!f.license_no.trim()) errs.license_no = 'Enter your license number.'
      if (!f.zone_id) errs.zone_id = 'Choose the zone you deliver in.'
    }
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const body: Record<string, unknown> = {
        first_name: f.first_name, middle_name: f.middle_name || null, last_name: f.last_name, username: f.username.trim(),
        password: f.password, email: f.email.trim(), phone: f.phone.trim(), dob: f.dob || null,
      }
      if (role === 'rider') Object.assign(body, { vehicle_type: f.vehicle_type, plate_no: f.plate_no.trim(), license_no: f.license_no.trim(), zone_id: Number(f.zone_id) })
      const r = await api.post(`/api/auth/register/${role}`, body)
      toast.success(r.message, 'Account created')
      onDone()
    } catch (err: any) {
      if (err.field) setErrors({ [err.field]: err.message })
      toast.error(err.message)
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="grid max-h-[56vh] grid-cols-2 gap-3 overflow-y-auto pr-1" noValidate>
      <Input label="First name" value={f.first_name} onChange={set('first_name')} error={errors.first_name} maxLength={30} />
      <Input label="Last name" value={f.last_name} onChange={set('last_name')} error={errors.last_name} maxLength={30} />
      <Input label="Middle name" hint="Optional" value={f.middle_name} onChange={set('middle_name')} maxLength={30} />
      <Input label="Birth date" hint="Optional" type="date" value={f.dob} onChange={set('dob')} error={errors.dob} />
      <Input className="col-span-2" label="E-mail" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} maxLength={100} />
      <Input label="Phone" inputMode="numeric" placeholder="01xxxxxxxxx" value={f.phone} onChange={(e) => setF((s) => ({ ...s, phone: e.target.value.replace(/\D/g, '').slice(0, 11) }))} error={errors.phone} />
      <Input label="Username" autoComplete="username" value={f.username} onChange={set('username')} error={errors.username} maxLength={30} />
      <Input label="Password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={errors.password} maxLength={30} />
      <Input label="Repeat password" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={errors.confirm} maxLength={30} />
      {role === 'rider' && (
        <>
          <Select label="Vehicle" value={f.vehicle_type} onChange={set('vehicle_type')} error={errors.vehicle_type}>
            {['Motorcycle', 'Bicycle', 'Car', 'Scooter'].map((v) => <option key={v}>{v}</option>)}
          </Select>
          <Select label="Delivery zone" value={f.zone_id} onChange={set('zone_id')} error={errors.zone_id}>
            <option value="">Choose a zone</option>
            {zones.map((z) => <option key={z.zone_id} value={z.zone_id}>{z.zone_name}</option>)}
          </Select>
          <Input label="Plate number" value={f.plate_no} onChange={set('plate_no')} error={errors.plate_no} maxLength={15} />
          <Input label="License number" value={f.license_no} onChange={set('license_no')} error={errors.license_no} maxLength={20} />
        </>
      )}
      <button className="btn-primary col-span-2 mt-1 py-2.5" disabled={busy}>{busy && <Spinner />} Create {ROLE_LABEL[role].toLowerCase()} account</button>
    </form>
  )
}

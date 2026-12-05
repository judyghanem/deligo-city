// Frame for the partner, rider and admin workspaces: a night-sky side rail and a content column.
import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useSession } from '../store/session'
import { Wordmark } from './brand'

export interface NavItem { to: string; label: string; end?: boolean; badge?: ReactNode }

export function DashShell({ role, subtitle, nav, children }: { role: string; subtitle?: ReactNode; nav: NavItem[]; children: ReactNode }) {
  const user = useSession((s) => s.user)
  const logout = useSession((s) => s.logout)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const rail = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-5">
        <Wordmark />
        <div className="eyebrow mt-4 text-gold">{role}</div>
        <div className="mt-1 text-[15px] font-bold">{user?.name}</div>
        {subtitle && <div className="mt-0.5 text-[12px] text-mist">{subtitle}</div>}
      </div>
      <nav className="flex-1 space-y-0.5 px-3" aria-label={`${role} sections`}>
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center justify-between rounded-xs px-3 py-2 text-[13.5px] font-semibold transition-colors ${isActive ? 'bg-white/[0.06] text-ivory shadow-[inset_2px_0_0_var(--color-cyan)]' : 'text-mist hover:bg-white/[0.03] hover:text-ivory'}`}>
            {n.label}{n.badge}
          </NavLink>
        ))}
      </nav>
      <div className="border-t hairline px-5 py-4">
        <button className="text-[13px] font-semibold text-mist hover:text-coral" onClick={() => { logout(); navigate('/') }}>Sign out</button>
      </div>
    </div>
  )
  return (
    <div className="min-h-full bg-night-900">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(900px_420px_at_100%_-10%,rgba(139,124,246,.12),transparent),radial-gradient(700px_380px_at_0%_110%,rgba(63,224,240,.06),transparent)]" aria-hidden />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r hairline bg-night-950/80 backdrop-blur lg:block">{rail}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b hairline bg-night-950/90 px-4 py-3 backdrop-blur lg:hidden">
        <Wordmark compact />
        <button className="btn-ghost btn-sm" onClick={() => setOpen(true)} aria-label="Open navigation">Menu</button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-night-950/70" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r hairline bg-night-950 anim-fade-in">{rail}</aside>
        </div>
      )}
      <main className="relative px-4 py-6 sm:px-8 lg:ml-60 lg:py-8">
        <div className="mx-auto max-w-[1180px] anim-fade-up">{children}</div>
      </main>
    </div>
  )
}

/** Simple horizontal bar, used in reports (values relative to the row maximum). */
export function Bar({ value, max, tone = 'cyan' }: { value: number; max: number; tone?: 'cyan' | 'amber' | 'violet' | 'mint' }) {
  const color = { cyan: 'bg-cyan', amber: 'bg-amber', violet: 'bg-violet', mint: 'bg-mint' }[tone]
  return (
    <div className="h-1.5 w-full rounded-full bg-night-700">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${max > 0 ? Math.max(2, (value / max) * 100) : 0}%` }} />
    </div>
  )
}

/** From / to date inputs for reports. */
export function RangePicker({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input type="date" className="field h-9 py-1 text-[12.5px]" value={from} max={to} onChange={(e) => onChange(e.target.value, to)} aria-label="From date" />
      <span className="text-fog">→</span>
      <input type="date" className="field h-9 py-1 text-[12.5px]" value={to} min={from} onChange={(e) => onChange(from, e.target.value)} aria-label="To date" />
    </div>
  )
}

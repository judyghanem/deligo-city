import { useEffect, useId, useRef, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react'
import { create } from 'zustand'
import { useToasts } from '../store/toast'

// ---------- Form fields ----------
export function Field({ label, hint, error, children, className = '' }: { label: string; hint?: string; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[12px] text-coral">{error}</span> : hint ? <span className="mt-1 block text-[11.5px] text-fog">{hint}</span> : null}
    </label>
  )
}

export function Input({ label, hint, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <input className="field" aria-invalid={!!error} {...rest} />
    </Field>
  )
}

export function Select({ label, hint, error, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      <select className="field" aria-invalid={!!error} {...rest}>{children}</select>
    </Field>
  )
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
}

export function Busy({ busy, children }: { busy: boolean; children: ReactNode }) {
  return <>{busy ? <Spinner /> : null}{children}</>
}

// ---------- Status chips ----------
const STATUS_STYLE: Record<string, string> = {
  Active: 'border-mint/40 text-mint bg-mint/[0.06]',
  Delivered: 'border-mint/40 text-mint bg-mint/[0.06]',
  Open: 'border-mint/40 text-mint bg-mint/[0.06]',
  Pending: 'border-amber/40 text-amber bg-amber/[0.06]',
  Placed: 'border-cyan/40 text-cyan bg-cyan/[0.06]',
  Assigned: 'border-violet/50 text-violet bg-violet/[0.08]',
  'Picked Up': 'border-amber/40 text-amber bg-amber/[0.06]',
  'In Progress': 'border-amber/40 text-amber bg-amber/[0.06]',
  Suspended: 'border-coral/40 text-coral bg-coral/[0.06]',
  Cancelled: 'border-fog/50 text-mist bg-white/[0.02]',
  Rejected: 'border-coral/40 text-coral bg-coral/[0.06]',
  Blacklisted: 'border-coral/40 text-coral bg-coral/[0.06]',
  Closed: 'border-fog/50 text-mist bg-white/[0.02]',
  Unused: 'border-cyan/40 text-cyan bg-cyan/[0.06]',
  Available: 'border-mint/40 text-mint bg-mint/[0.06]',
  'Sold out': 'border-fog/50 text-mist bg-white/[0.02]',
}
export function StatusChip({ status }: { status: string }) {
  return <span className={`chip ${STATUS_STYLE[status] || 'border-slate-line text-ivory-dim'}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{status}</span>
}

// ---------- Layout bits ----------
export function SectionTitle({ eyebrow, title, children, className = '' }: { eyebrow?: string; title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-4 ${className}`}>
      <div>
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h2 className="display text-[30px] leading-[1.05] text-ivory">{title}</h2>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Stat({ label, value, sub, tone = 'ivory' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'ivory' | 'cyan' | 'amber' | 'coral' | 'mint' }) {
  const color = { ivory: 'text-ivory', cyan: 'text-cyan', amber: 'text-amber', coral: 'text-coral', mint: 'text-mint' }[tone]
  return (
    <div className="panel-flat px-4 py-3.5">
      <div className="eyebrow">{label}</div>
      <div className={`mt-1.5 font-mono text-[24px] font-semibold tabular-nums tracking-tight ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-mist">{sub}</div>}
    </div>
  )
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      {icon || <div className="h-10 w-10 rounded-full border border-dashed border-slate-soft" />}
      <div className="text-[14px] font-semibold text-ivory-dim">{title}</div>
      {children && <div className="max-w-sm text-[13px] text-mist">{children}</div>}
    </div>
  )
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="panel-flat flex items-start gap-3 border-coral/30 px-4 py-3 text-[13px]">
      <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-coral" />
      <div className="flex-1 text-ivory-dim">{message}</div>
      {onRetry && <button className="btn-link" onClick={onRetry}>Try again</button>}
    </div>
  )
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, children, width = 'max-w-lg', eyebrow }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: string; eyebrow?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    ref.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 anim-fade-in" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-night-950/70 backdrop-blur-sm" onClick={onClose} />
      <div ref={ref} className={`panel relative w-full ${width} max-h-[90vh] overflow-y-auto anim-fade-up`}>
        <div className="flex items-start justify-between gap-4 border-b hairline px-5 py-4">
          <div>
            {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
            <h3 className="text-[17px] font-bold tracking-tight">{title}</h3>
          </div>
          <button className="-mr-1 rounded-sm p-1 text-mist hover:text-ivory" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 20 20" className="h-5 w-5"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

// ---------- Confirm dialog (for actions that cannot be undone) ----------
interface ConfirmReq { title: string; body: ReactNode; confirm: string; danger?: boolean; resolve: (v: boolean) => void }
const useConfirmStore = create<{ req: ConfirmReq | null; set: (r: ConfirmReq | null) => void }>((set) => ({ req: null, set: (req) => set({ req }) }))

export function confirmAction(opts: Omit<ConfirmReq, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useConfirmStore.getState().set({ ...opts, resolve }))
}

export function ConfirmHost() {
  const { req, set } = useConfirmStore()
  if (!req) return null
  const close = (v: boolean) => { req.resolve(v); set(null) }
  return (
    <Modal open onClose={() => close(false)} title={req.title} eyebrow="Please confirm">
      <div className="text-[14px] leading-relaxed text-ivory-dim">{req.body}</div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={() => close(false)}>Keep it</button>
        <button className={req.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)}>{req.confirm}</button>
      </div>
    </Modal>
  )
}

// ---------- Toasts ----------
export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`panel pointer-events-auto flex items-start gap-3 px-4 py-3 anim-fade-up ${t.kind === 'error' ? 'border-coral/40' : t.kind === 'success' ? 'border-mint/30' : ''}`}>
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.kind === 'error' ? 'bg-coral' : t.kind === 'success' ? 'bg-mint' : 'bg-cyan'}`} />
          <div className="flex-1">
            {t.title && <div className="text-[13px] font-bold">{t.title}</div>}
            <div className="text-[13px] leading-snug text-ivory-dim">{t.message}</div>
          </div>
          <button className="text-mist hover:text-ivory" onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <svg viewBox="0 0 20 20" className="h-4 w-4"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
        </div>
      ))}
    </div>
  )
}

// ---------- Tabs ----------
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[] }) {
  const id = useId()
  return (
    <div role="tablist" className="inline-flex rounded-sm border border-slate-line bg-night-950/50 p-0.5">
      {items.map((it) => (
        <button key={it.value} id={`${id}-${it.value}`} role="tab" aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={`rounded-xs px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${value === it.value ? 'bg-night-700 text-ivory shadow-[inset_0_0_0_1px_rgba(63,224,240,.35)]' : 'text-mist hover:text-ivory'}`}>
          {it.label}
        </button>
      ))}
    </div>
  )
}

/** Small hook: run an async loader and keep { data, error, loading, reload }. */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    loader().then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((e) => alive && setState({ data: null, error: e?.message || 'Could not load this page.', loading: false }))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  return { ...state, reload: () => setN((x) => x + 1) }
}

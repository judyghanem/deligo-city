import type { CityBusiness } from '../lib/types'
import { identityOf, type Identity } from '../lib/brand'

/** The DeliGo wordmark: a "D" route-mark with an amber stop, plus the name. */
export function Wordmark({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 40 40" className="h-7 w-7 shrink-0" aria-hidden>
        <defs>
          <linearGradient id="wm" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#5ce9f6" /><stop offset="1" stopColor="#8b7cf6" />
          </linearGradient>
        </defs>
        <path d="M10 7h10c8.3 0 14 5.3 14 13s-5.7 13-14 13H10z" fill="none" stroke="url(#wm)" strokeWidth="3.2" strokeLinejoin="round" />
        <path d="M10 13.5h7" stroke="#3fe0f0" strokeWidth="3.2" strokeLinecap="round" opacity=".55" />
        <circle cx="20.5" cy="20" r="3.6" fill="#ffb54a" />
      </svg>
      {!compact && (
        <span className="text-[19px] font-extrabold tracking-[-0.02em] leading-none">
          Deli<span className="text-cyan">Go</span>
        </span>
      )}
    </span>
  )
}

function shapePath(shape: Identity['shape']) {
  switch (shape) {
    case 'diamond': return <path d="M50 4 96 50 50 96 4 50Z" />
    case 'arch': return <path d="M12 96V44C12 22 29 6 50 6s38 16 38 38v52Z" />
    case 'hex': return <path d="M50 4 90 27v46L50 96 10 73V27Z" />
    case 'shield': return <path d="M50 4 90 16v34c0 24-17 40-40 46C27 90 10 74 10 50V16Z" />
    case 'cross': return <rect x="6" y="6" width="88" height="88" rx="14" />
    default: return <circle cx="50" cy="50" r="46" />
  }
}

/** A business logo generated from its database record (no image files needed). */
export function BusinessMark({ business, size = 44, glow = true }: {
  business: Pick<CityBusiness, 'business_type' | 'cuisine_type' | 'food_category' | 'business_name' | 'business_id'>
  size?: number
  glow?: boolean
}) {
  const id = identityOf(business)
  const fontFamily = id.font === 'serif' || id.font === 'script' ? "'Instrument Serif', serif"
    : id.font === 'mono' ? "'JetBrains Mono Variable', monospace" : "'Manrope Variable', sans-serif"
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" role="img" aria-label={`${business.business_name} logo`}
      style={glow ? { filter: `drop-shadow(0 0 ${size / 7}px ${id.neon}66)` } : undefined}>
      <g fill="#0b1124" stroke={id.neon} strokeWidth="3.5">{shapePath(id.shape)}</g>
      {id.shape === 'cross' ? (
        <path d="M41 22h18v19h19v18H59v19H41V59H22V41h19z" fill={id.neon} />
      ) : (
        <text x="50" y={id.font === 'serif' || id.font === 'script' ? 64 : 61} textAnchor="middle" fill={id.neon}
          fontFamily={fontFamily} fontStyle={id.font === 'script' ? 'italic' : 'normal'}
          fontWeight={id.font === 'sans' ? 800 : id.font === 'mono' ? 700 : 400}
          fontSize={id.font === 'serif' || id.font === 'script' ? 44 : 34} letterSpacing={id.font === 'sans' ? -1 : 0}>
          {id.monogram}
        </text>
      )}
      <circle cx="50" cy="88" r="3" fill={id.accent} />
    </svg>
  )
}

export function Stars({ value, size = 12 }: { value: number | null | undefined; size?: number }) {
  const v = value ?? 0
  return (
    <span className="inline-flex items-center gap-[2px]" aria-label={value == null ? 'No ratings yet' : `${Number(v).toFixed(1)} out of 5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, v - i))
        return (
          <svg key={i} viewBox="0 0 20 20" width={size} height={size} aria-hidden>
            <defs>
              <linearGradient id={`s${i}-${Math.round(fill * 100)}`}>
                <stop offset={`${fill * 100}%`} stopColor="#ffb54a" /><stop offset={`${fill * 100}%`} stopColor="#2b3a5c" />
              </linearGradient>
            </defs>
            <path d="m10 1.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8Z" fill={`url(#s${i}-${Math.round(fill * 100)})`} />
          </svg>
        )
      })}
    </span>
  )
}

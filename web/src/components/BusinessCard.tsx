// Restaurant / pharmacy card with its photo, as on a delivery app's home page.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { CityBusiness } from '../lib/types'
import { businessPhoto, productPhoto } from '../lib/photos'
import { BusinessMark } from './brand'
import { egp, rating } from '../lib/format'

export const kindLabel = (b: Pick<CityBusiness, 'business_type' | 'cuisine_type' | 'food_category' | 'pharmacy_type'>) =>
  b.business_type === 'Pharmacy' ? `Pharmacy${b.pharmacy_type ? ` · ${b.pharmacy_type}` : ''}` : [b.cuisine_type, b.food_category].filter(Boolean).join(' · ')

/** Image that fades in when loaded and keeps a dark placeholder until then. */
export function Photo({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className={`relative overflow-hidden bg-night-800 ${className}`}>
      <img src={src} alt={alt} loading="lazy" decoding="async" onLoad={() => setLoaded(true)}
        className={`h-full w-full object-cover transition-[opacity,transform] duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  )
}

export function ProductThumb({ p, size = 56, className = '' }: { p: { product_name: string; category?: string | null; description?: string | null }; size?: number; className?: string }) {
  return <Photo src={productPhoto(p, size * 2, size * 2)} alt={p.product_name} className={`shrink-0 rounded-sm ${className}`} />
}

export function BusinessCard({ b, outsideZone = false }: { b: CityBusiness; outsideZone?: boolean }) {
  const closed = b.status !== 'Active' || !b.is_open_now
  const badge = b.status === 'Pending' ? 'Opening soon' : b.status === 'Suspended' ? 'Not taking orders' : !b.is_open_now ? 'Closed now' : null
  return (
    <Link to={`/b/${b.business_id}`} className="group block">
      <div className="relative">
        <Photo src={businessPhoto(b, 720, 440)} alt={b.business_name}
          className={`aspect-[16/10] rounded-md border border-white/[0.06] transition-transform duration-300 group-hover:-translate-y-0.5 ${closed ? '[&_img]:grayscale-[0.6] [&_img]:brightness-75' : ''}`} />
        <div className="pointer-events-none absolute inset-0 rounded-md bg-gradient-to-t from-night-950/70 via-transparent to-transparent" />
        {badge && <span className="absolute left-3 top-3 rounded-full bg-night-950/85 px-2.5 py-1 text-[11px] font-semibold text-amber backdrop-blur">{badge}</span>}
        {b.status === 'Active' && b.is_open_now && (
          <span className="absolute right-3 top-3 rounded-full bg-night-950/85 px-2.5 py-1 font-mono text-[11px] text-ivory backdrop-blur">{b.expected_delivery_time} min</span>
        )}
        <div className="absolute bottom-3 left-3 rounded-sm bg-night-950/90 p-1 backdrop-blur"><BusinessMark business={b} size={34} glow={false} /></div>
      </div>
      <div className="mt-2.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15.5px] font-bold group-hover:text-cyan">{b.business_name}</h3>
          <p className="truncate text-[12.5px] text-mist">{kindLabel(b)} · {b.zone_name}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[12px] font-semibold">
          <span className="text-amber">★</span>{rating(b.avg_rating)}{b.ratings_count > 0 && <span className="font-normal text-fog">({b.ratings_count})</span>}
        </span>
      </div>
      <p className="mt-0.5 text-[12px] text-fog">
        {egp(b.delivery_fee)} delivery{outsideZone && <span className="text-amber"> · not in your area</span>}
      </p>
    </Link>
  )
}

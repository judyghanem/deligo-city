// Frame for pages that open above the city (business, list, checkout, orders, account).
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCity } from '../store/city'
import { useSession } from '../store/session'
import { useCustomer, cartCount } from '../store/customer'

export function OverlayPage({ children, wide = false, back }: { children: ReactNode; wide?: boolean; back?: { to: string; label: string } }) {
  const mode3d = useCity((s) => s.mode3d)
  const user = useSession((s) => s.user)
  const { cart, setCartOpen } = useCustomer()
  const navigate = useNavigate()
  const count = cartCount(cart)
  const target = back ?? (mode3d ? { to: '/city', label: 'Back to the street' } : { to: '/city/discover', label: 'All businesses' })
  return (
    <div className={`relative mx-auto w-full ${wide ? 'max-w-[1180px]' : 'max-w-[980px]'} px-3 pb-16 pt-3 sm:px-6 sm:pt-6`}>
      <div className="sticky top-0 z-20 -mx-3 mb-4 flex items-center gap-2 bg-gradient-to-b from-night-950/90 via-night-950/70 to-transparent px-3 pb-4 pt-1 sm:-mx-6 sm:px-6">
        <button className="btn-ghost btn-sm bg-night-900/70 backdrop-blur" onClick={() => navigate(target.to)}>
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden><path d="M12 4 6 10l6 6" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          {target.label}
        </button>
        <div className="flex-1" />
        {user?.role === 'customer' && (
          <>
            <Link to="/city/orders" className="btn-ghost btn-sm hidden bg-night-900/70 sm:inline-flex">Orders</Link>
            <Link to="/city/account" className="btn-ghost btn-sm hidden bg-night-900/70 sm:inline-flex">Account</Link>
            <button className="btn-ghost btn-sm bg-night-900/70" onClick={() => setCartOpen(true)}>
              Bag {count > 0 && <span className="rounded-xs bg-cyan px-1.5 font-mono text-[11px] font-bold text-night-950">{count}</span>}
            </button>
          </>
        )}
        {!user && <Link to="/" state={{ need: 'customer' }} className="btn-primary btn-sm">Sign in to order</Link>}
      </div>
      <div className="anim-fade-up">{children}</div>
    </div>
  )
}

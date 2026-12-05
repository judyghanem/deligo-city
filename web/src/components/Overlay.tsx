// Page container for the delivery website (the header and footer come from SiteLayout).
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function OverlayPage({ children, wide = false, back }: { children: ReactNode; wide?: boolean; back?: { to: string; label: string } }) {
  return (
    <div className={`mx-auto w-full ${wide ? 'max-w-[1240px]' : 'max-w-[1080px]'} px-4 pb-10 pt-5 sm:px-6 sm:pt-7`}>
      {back && (
        <Link to={back.to} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-mist hover:text-ivory">
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden><path d="M12 4 6 10l6 6" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          {back.label}
        </Link>
      )}
      <div className="anim-fade-up">{children}</div>
    </div>
  )
}

import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSession, HOME_OF } from './store/session'
import { useCity } from './store/city'
import type { Role } from './lib/types'
import { ConfirmHost, Toaster } from './components/ui'
import LoadingScreen from './pages/LoadingScreen'
import { api } from './lib/api'
import { toast } from './store/toast'

const Start = lazy(() => import('./pages/Start'))
const Home = lazy(() => import('./pages/Home'))
const SiteLayout = lazy(() => import('./components/SiteLayout'))
const Explore = lazy(() => import('./pages/Explore'))
const BusinessPage = lazy(() => import('./pages/BusinessPage'))
const Discover = lazy(() => import('./pages/Discover'))
const Checkout = lazy(() => import('./pages/customer/Checkout'))
const Orders = lazy(() => import('./pages/customer/Orders'))
const OrderDetail = lazy(() => import('./pages/customer/OrderDetail'))
const Account = lazy(() => import('./pages/customer/Account'))
const PartnerApp = lazy(() => import('./pages/partner/PartnerApp'))
const RiderApp = lazy(() => import('./pages/rider/RiderApp'))
const AdminApp = lazy(() => import('./pages/admin/AdminApp'))

/** Pages of a user type open only for a signed-in user of that type. */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const user = useSession((s) => s.user)
  const location = useLocation()
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname, need: role }} />
  if (user.role !== role) return <Navigate to={HOME_OF[user.role]} replace />
  return <>{children}</>
}

/** The shop and the city are for guests and customers; partners, riders and admins have their own home. */
function CityAccess({ children }: { children: ReactNode }) {
  const user = useSession((s) => s.user)
  if (user && user.role !== 'customer') return <Navigate to={HOME_OF[user.role]} replace />
  return <>{children}</>
}

function SessionWatcher() {
  const expired = useSession((s) => s.expired)
  useEffect(() => { if (expired) toast.info('Your session has ended. Please sign in again.') }, [expired])
  return null
}

export default function App() {
  const hydrate = useSession((s) => s.hydrate)
  const ready = useSession((s) => s.ready)
  const loadCity = useCity((s) => s.load)
  const [server, setServer] = useState<'waking' | 'up' | 'down'>('waking')
  const [fontsReady, setFontsReady] = useState(false)

  useEffect(() => {
    let alive = true
    // Wake the API (and through it the database). Free hosting sleeps when idle.
    ;(async () => {
      for (let i = 0; i < 6 && alive; i++) {
        try {
          await api.get('/api/health', { timeout: 70_000 })
          if (!alive) return
          setServer('up')
          await hydrate()
          loadCity()
          return
        } catch { await new Promise((r) => setTimeout(r, 2500)) }
      }
      if (alive) { setServer('down'); await hydrate() }
    })()
    Promise.all([
      document.fonts.load("400 40px 'Instrument Serif'"),
      document.fonts.load("italic 400 40px 'Instrument Serif'"),
      document.fonts.load("800 40px 'Manrope Variable'"),
      document.fonts.load("700 40px 'JetBrains Mono Variable'"),
    ]).finally(() => setFontsReady(true))
    return () => { alive = false }
  }, [hydrate, loadCity])

  if (!ready || !fontsReady || server === 'waking') {
    return <LoadingScreen stage={server === 'waking' ? 'server' : 'session'} />
  }

  return (
    <HashRouter>
      <SessionWatcher />
      <Suspense fallback={<LoadingScreen stage="page" />}>
        <Routes>
          <Route path="/signin" element={<Start serverDown={server === 'down'} />} />
          <Route element={<CityAccess><SiteLayout /></CityAccess>}>
            <Route index element={<Home />} />
            <Route path="browse" element={<Discover />} />
            <Route path="b/:id" element={<BusinessPage />} />
            <Route path="checkout" element={<RequireRole role="customer"><Checkout /></RequireRole>} />
            <Route path="orders" element={<RequireRole role="customer"><Orders /></RequireRole>} />
            <Route path="orders/:id" element={<RequireRole role="customer"><OrderDetail /></RequireRole>} />
            <Route path="account" element={<RequireRole role="customer"><Account /></RequireRole>} />
          </Route>
          <Route path="/city" element={<CityAccess><Explore /></CityAccess>} />
          <Route path="/city/*" element={<Navigate to="/city" replace />} />
          <Route path="/partner/*" element={<RequireRole role="partner"><PartnerApp /></RequireRole>} />
          <Route path="/rider/*" element={<RequireRole role="rider"><RiderApp /></RequireRole>} />
          <Route path="/admin/*" element={<RequireRole role="admin"><AdminApp /></RequireRole>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster />
      <ConfirmHost />
    </HashRouter>
  )
}

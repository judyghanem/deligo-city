// The city: a 3D district generated from the database, with its HUD. Business pages, checkout,
// orders and the account open as overlays above the (paused) city, so "back to the street"
// returns the walker exactly where they were.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useCity } from '../store/city'
import { useSession } from '../store/session'
import { useCustomer } from '../store/customer'
import { buildLayout } from '../city/layout'
import { Minimap } from '../city/hud/Minimap'
import { DistrictBanner, Joystick, ProximityCard, SprintButton, TopBar, Tutorial, useTouch } from '../city/hud/Hud'
import { CartDrawer } from '../components/CartDrawer'
import { ErrorNote, Spinner } from '../components/ui'
import type { CityBusiness } from '../lib/types'

const CityScene = lazy(() => import('../city/CityScene'))

/** Static night backdrop used behind overlays in 2D mode. */
export function NightBackdrop() {
  return (
    <div className="fixed inset-0 -z-0 overflow-hidden bg-night-900" aria-hidden>
      <div className="absolute inset-0 bg-[radial-gradient(1200px_500px_at_20%_-10%,rgba(139,124,246,.16),transparent),radial-gradient(900px_420px_at_90%_10%,rgba(63,224,240,.09),transparent)]" />
      <svg className="absolute bottom-0 left-0 w-full opacity-50" viewBox="0 0 1200 240" preserveAspectRatio="none">
        <path fill="#0b1226" d="M0 240V150h40v-30h30v50h50V90h40v60h30v-40h60v70h40V60h50v110h30v-60h70v80h40V100h30v-30h40v170h50v-90h60v40h40V80h50v90h30v-50h60v120h40v-80h50v30h40V110h60v130Z" />
      </svg>
    </div>
  )
}

export default function Explore() {
  const { businesses, zones, status, error, load, mode3d } = useCity()
  const requestTeleport = useCity((s) => s.requestTeleport)
  const user = useSession((s) => s.user)
  const profile = useCustomer((s) => s.profile)
  const refresh = useCustomer((s) => s.refresh)
  const location = useLocation()
  const navigate = useNavigate()
  const touch = useTouch()
  const [entering, setEntering] = useState<number | null>(null)
  const [fade, setFade] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)

  const onStreet = location.pathname === '/city' || location.pathname === '/city/'
  const layout = useMemo(() => buildLayout(businesses, zones), [businesses, zones])

  useEffect(() => { load() }, [load])
  useEffect(() => { if (user?.role === 'customer') refresh() }, [user, refresh])
  // In 2D mode the street itself is the list.
  useEffect(() => { if (!mode3d && onStreet) navigate('/city/discover', { replace: true }) }, [mode3d, onStreet, navigate])
  // Coming back to the street: clear the entering state and fade back in.
  useEffect(() => { if (onStreet) { setEntering(null); setFade(false) } }, [onStreet])

  const enter = useCallback((id: number) => {
    if (entering != null) return
    setEntering(id)
    setTimeout(() => setFade(true), 450)
    setTimeout(() => navigate(`/city/b/${id}`), 950)
  }, [entering, navigate])

  const pick = useCallback((b: CityBusiness) => {
    if (mode3d) {
      if (!onStreet) navigate('/city')
      requestTeleport(b.business_id)
    } else navigate(`/city/b/${b.business_id}`)
  }, [mode3d, onStreet, navigate, requestTeleport])

  if (status === 'error' || (status === 'ready' && zones.length === 0)) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <NightBackdrop />
        <div className="relative w-full max-w-md">
          <ErrorNote message={error || 'The city has no districts yet.'} onRetry={() => load(true)} />
        </div>
      </div>
    )
  }

  const showScene = mode3d && status === 'ready'
  return (
    <div className="fixed inset-0 overflow-hidden bg-night-950">
      {showScene ? (
        <Suspense fallback={null}>
          <CityScene
            businesses={businesses}
            zones={zones}
            activeZoneId={profile?.active_zone_id ?? null}
            entering={entering}
            onEnter={enter}
            paused={!onStreet}
            frozen={!onStreet}
            onReady={() => setSceneReady(true)}
          />
        </Suspense>
      ) : <NightBackdrop />}

      {showScene && !sceneReady && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-night-950">
          <div className="flex items-center gap-3 text-[13px] text-mist"><Spinner /> Building the district from the database…</div>
        </div>
      )}

      {/* fade to black while walking through a door */}
      <div className={`pointer-events-none absolute inset-0 z-30 bg-night-950 transition-opacity duration-500 ${fade && onStreet ? 'opacity-100' : 'opacity-0'}`} />

      {showScene && onStreet && (
        <div className="pointer-events-none absolute inset-0">
          <TopBar onPick={pick} />
          <DistrictBanner layout={layout} />
          {entering == null && <ProximityCard onEnter={enter} />}
          <div className="pointer-events-auto absolute bottom-4 left-4 z-10 hidden md:block"><Minimap layout={layout} /></div>
          {!touch && (
            <div className="absolute bottom-4 right-4 z-10 hidden items-center gap-3 font-mono text-[10.5px] text-fog lg:flex">
              <span><b className="text-ivory-dim">WASD</b> walk</span><span><b className="text-ivory-dim">Shift</b> run</span>
              <span><b className="text-ivory-dim">Drag</b> look</span><span><b className="text-ivory-dim">E</b> enter</span>
            </div>
          )}
          {touch && <><Joystick /><SprintButton /></>}
          <Tutorial touch={touch} />
        </div>
      )}

      {/* overlays: business page, list view, checkout, orders, account */}
      {!onStreet && (
        <div className={`absolute inset-0 z-40 overflow-y-auto ${mode3d ? 'bg-night-950/55 backdrop-blur-[3px]' : ''}`}>
          <Suspense fallback={<div className="flex h-full items-center justify-center"><Spinner className="h-6 w-6 text-cyan" /></div>}>
            <Outlet />
          </Suspense>
        </div>
      )}
      {user?.role === 'customer' && <CartDrawer />}
    </div>
  )
}

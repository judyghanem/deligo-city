import { useEffect, useState } from 'react'
import { Wordmark } from '../components/brand'

const LINES = [
  'Switching on the street lights',
  'Polishing the neon',
  'Warming up the kitchens',
  'Calling the riders in',
]

export default function LoadingScreen({ stage }: { stage: 'server' | 'session' | 'page' }) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500)
    return () => clearInterval(id)
  }, [])
  const line = LINES[Math.floor(elapsed / 3) % LINES.length]
  const progress = stage === 'page' ? 90 : stage === 'session' ? 80 : Math.min(72, 12 + elapsed * 1.6)
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-night-900">
      {/* skyline silhouette */}
      <svg className="absolute bottom-0 left-0 w-full opacity-60" viewBox="0 0 1200 240" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="ls" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#151e38" /><stop offset="1" stopColor="#070b18" /></linearGradient>
        </defs>
        <path fill="url(#ls)" d="M0 240V150h40v-30h30v50h50V90h40v60h30v-40h60v70h40V60h50v110h30v-60h70v80h40V100h30v-30h40v170h50v-90h60v40h40V80h50v90h30v-50h60v120h40v-80h50v30h40V110h60v130Z" />
        {Array.from({ length: 70 }).map((_, i) => (
          <rect key={i} x={(i * 173) % 1180 + 10} y={110 + ((i * 37) % 110)} width="5" height="4" fill={i % 3 ? '#ffb54a' : '#3fe0f0'} opacity={0.25 + ((i * 13) % 10) / 20} />
        ))}
      </svg>
      <div className="relative w-[min(420px,86vw)] text-center anim-fade-in">
        <div className="flex justify-center"><Wordmark className="scale-[1.6]" /></div>
        <div className="eyebrow mt-8">Night District</div>
        <div className="mt-6 h-[2px] w-full overflow-hidden rounded-full bg-night-700">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan via-violet to-amber transition-[width] duration-700 ease-out" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-3 h-5 text-[13px] text-mist">{line}…</div>
        {stage === 'server' && elapsed > 5 && (
          <p className="mx-auto mt-5 max-w-[340px] text-[12.5px] leading-relaxed text-fog anim-fade-in">
            DeliGo runs on free hosting that sleeps when nobody is around. The server and its SQL database are waking up; this can take up to a minute.
          </p>
        )}
      </div>
    </div>
  )
}

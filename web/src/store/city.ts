import { create } from 'zustand'
import { api } from '../lib/api'
import type { CityBusiness, Zone } from '../lib/types'

export type Quality = 'high' | 'medium' | 'low'

function initialQuality(): Quality {
  const saved = localStorage.getItem('deligo.quality') as Quality | null
  if (saved === 'high' || saved === 'medium' || saved === 'low') return saved
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
  const cores = navigator.hardwareConcurrency || 4
  const mem = (navigator as any).deviceMemory || 8
  if (mobile || cores <= 4 || mem <= 4) return 'low'
  if (cores <= 8) return 'medium'
  return 'high'
}

interface CityState {
  businesses: CityBusiness[]
  zones: Zone[]
  categories: { category: string; product_count: number }[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  load: (force?: boolean) => Promise<void>

  quality: Quality
  setQuality: (q: Quality) => void
  /** Area chosen by a guest to see what delivers there (customers use their active address). */
  guestZoneId: number | null
  setGuestZone: (id: number | null) => void

  // live exploration state (written by the 3D scene, read by the HUD)
  nearbyId: number | null
  targetId: number | null
  setNearby: (id: number | null) => void
  setTarget: (id: number | null) => void
  teleportTo: number | null
  requestTeleport: (id: number | null) => void
  enterRequest: number
  requestEnter: () => void
}

export const useCity = create<CityState>((set, get) => ({
  businesses: [],
  zones: [],
  categories: [],
  status: 'idle',
  error: null,
  async load(force = false) {
    if (!force && (get().status === 'loading' || get().status === 'ready')) return
    set({ status: get().status === 'ready' ? 'ready' : 'loading', error: null })
    try {
      const r = await api.get<{ businesses: CityBusiness[]; zones: Zone[]; categories: { category: string; product_count: number }[] }>('/api/city')
      set({ ...r, status: 'ready' })
    } catch (e: any) {
      set({ status: 'error', error: e.message })
    }
  },

  quality: initialQuality(),
  setQuality(q) { localStorage.setItem('deligo.quality', q); set({ quality: q }) },
  guestZoneId: Number(localStorage.getItem('deligo.zone')) || null,
  setGuestZone(id) { if (id) localStorage.setItem('deligo.zone', String(id)); else localStorage.removeItem('deligo.zone'); set({ guestZoneId: id }) },

  nearbyId: null,
  targetId: null,
  setNearby: (id) => { if (get().nearbyId !== id) set({ nearbyId: id }) },
  setTarget: (id) => set({ targetId: id }),
  teleportTo: null,
  requestTeleport: (id) => set({ teleportTo: id, targetId: id }),
  enterRequest: 0,
  requestEnter: () => set((s) => ({ enterRequest: s.enterRequest + 1 })),
}))

/** Mutable per-frame data shared between the scene and the minimap (no React re-renders). */
export const live = {
  player: { x: 0, z: 0, heading: 0 },
  cameraYaw: 0,
}

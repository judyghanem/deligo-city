import { create } from 'zustand'
import { api, getToken, setToken, onUnauthorized } from '../lib/api'
import type { Role, SessionUser } from '../lib/types'

interface SessionState {
  user: SessionUser | null
  ready: boolean
  expired: boolean
  hydrate: () => Promise<void>
  login: (role: Role, username: string, password: string) => Promise<SessionUser>
  logout: () => void
}

export const useSession = create<SessionState>((set) => ({
  user: null,
  ready: false,
  expired: false,
  async hydrate() {
    if (!getToken()) return set({ ready: true })
    try {
      const r = await api.get<{ user: SessionUser }>('/api/auth/me')
      set({ user: r.user, ready: true })
    } catch {
      setToken(null)
      set({ user: null, ready: true })
    }
  },
  async login(role, username, password) {
    const r = await api.post<{ token: string; user: SessionUser }>('/api/auth/login', { role, username, password })
    setToken(r.token)
    set({ user: r.user, expired: false })
    return r.user
  },
  logout() {
    setToken(null)
    set({ user: null })
  },
}))

onUnauthorized(() => useSession.setState({ user: null, expired: true }))

export const HOME_OF: Record<Role, string> = {
  customer: '/city',
  partner: '/partner',
  rider: '/rider',
  admin: '/admin',
}

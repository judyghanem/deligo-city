// Thin client for the DeliGo API. The base URL is set at build time (VITE_API_URL);
// it is a public address, not a secret. The browser never sees database credentials.
import type { ApiResult } from './types'

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '')

const TOKEN_KEY = 'deligo.session'

export function getToken(): string | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY)
    if (!raw) return null
    const { token, exp } = JSON.parse(raw)
    if (Date.now() > exp) { localStorage.removeItem(TOKEN_KEY); return null }
    return token
  } catch { return null }
}
export function setToken(token: string | null) {
  if (!token) localStorage.removeItem(TOKEN_KEY)
  else localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: Date.now() + 8 * 3600 * 1000 - 60_000 }))
}

export class ApiError extends Error {
  status: number
  code?: number
  field?: string
  constructor(message: string, status: number, code?: number, field?: string) {
    super(message); this.status = status; this.code = code; this.field = field
  }
}

type Listener = () => void
const unauthorizedListeners = new Set<Listener>()
export const onUnauthorized = (fn: Listener) => { unauthorizedListeners.add(fn); return () => unauthorizedListeners.delete(fn) }

async function request<T>(method: string, path: string, body?: unknown, opts: { timeout?: number } = {}): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 75_000)
  const token = getToken()
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    })
  } catch {
    throw new ApiError('We could not reach the DeliGo server. Check your connection and try again; if the site was idle, the server may still be waking up.', 0)
  } finally {
    clearTimeout(timer)
  }
  let data: any = null
  try { data = await res.json() } catch { /* empty body */ }
  if (res.status === 401 && token) { setToken(null); unauthorizedListeners.forEach((fn) => fn()) }
  if (!res.ok) {
    throw new ApiError(data?.message || 'Something went wrong. Please try again.', res.status, data?.code, data?.field)
  }
  return data as T
}

export const api = {
  get: <T>(path: string, opts?: { timeout?: number }) => request<T>('GET', path, undefined, opts),
  post: <T = ApiResult>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T = ApiResult>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  del: <T = ApiResult>(path: string) => request<T>('DELETE', path),
}

export const qs = (o: Record<string, string | number | null | undefined>) =>
  '?' + Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')

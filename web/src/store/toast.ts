import { create } from 'zustand'

export interface Toast { id: number; kind: 'success' | 'error' | 'info'; title?: string; message: string }

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
}

let seq = 1
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push(t) {
    const id = seq++
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.kind === 'error' ? 7000 : 4200)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}))

export const toast = {
  success: (message: string, title?: string) => useToasts.getState().push({ kind: 'success', message, title }),
  error: (message: string, title?: string) => useToasts.getState().push({ kind: 'error', message, title }),
  info: (message: string, title?: string) => useToasts.getState().push({ kind: 'info', message, title }),
}

/** Show the API's outcome message (success or the reason + fix) for an action. */
export async function withToast<T extends { message?: string }>(p: Promise<T>, successTitle?: string): Promise<T | null> {
  try {
    const r = await p
    toast.success(r.message || 'Done.', successTitle)
    return r
  } catch (e: any) {
    toast.error(e?.message || 'Something went wrong. Please try again.')
    return null
  }
}

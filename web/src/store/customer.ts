// Customer-side state: profile + the server-side cart (the cart itself lives in SQL).
import { create } from 'zustand'
import { api } from '../lib/api'
import type { CartView, CustomerProfile } from '../lib/types'
import { toast } from './toast'

interface CustomerState {
  profile: CustomerProfile | null
  cart: CartView | null
  cartOpen: boolean
  busy: boolean
  refresh: () => Promise<void>
  refreshCart: () => Promise<void>
  setCartOpen: (v: boolean) => void
  add: (productId: number, quantity: number, notes?: string | null) => Promise<boolean>
  setQuantity: (productId: number, quantity: number) => Promise<void>
  setNotes: (productId: number, quantity: number, notes: string | null) => Promise<boolean>
  remove: (productId: number) => Promise<void>
  reset: () => void
}

export const useCustomer = create<CustomerState>((set, get) => ({
  profile: null,
  cart: null,
  cartOpen: false,
  busy: false,
  async refresh() {
    try {
      const cart = await api.get<CartView>('/api/customer/cart')
      set({ cart, profile: cart.profile })
    } catch { /* handled by session */ }
  },
  refreshCart: () => get().refresh(),
  setCartOpen: (v) => set({ cartOpen: v }),
  async add(productId, quantity, notes) {
    set({ busy: true })
    try {
      const r = await api.post<{ message: string; cart: CartView }>('/api/customer/cart/items', { product_id: productId, quantity, notes: notes || null })
      set({ cart: r.cart, profile: r.cart.profile })
      toast.success(r.message)
      return true
    } catch (e: any) {
      toast.error(e.message)
      return false
    } finally { set({ busy: false }) }
  },
  async setQuantity(productId, quantity) {
    set({ busy: true })
    try {
      const r = await api.put<{ message: string; cart: CartView }>(`/api/customer/cart/items/${productId}`, { quantity })
      set({ cart: r.cart })
    } catch (e: any) {
      toast.error(e.message)
      await get().refresh()
    } finally { set({ busy: false }) }
  },
  async setNotes(productId, quantity, notes) {
    set({ busy: true })
    try {
      const r = await api.put<{ message: string; cart: CartView }>(`/api/customer/cart/items/${productId}`, { quantity, notes: notes || null })
      set({ cart: r.cart })
      toast.success('Note saved.')
      return true
    } catch (e: any) {
      toast.error(e.message)
      return false
    } finally { set({ busy: false }) }
  },
  async remove(productId) {
    set({ busy: true })
    try {
      const r = await api.del<{ message: string; cart: CartView }>(`/api/customer/cart/items/${productId}`)
      set({ cart: r.cart })
    } catch (e: any) {
      toast.error(e.message)
    } finally { set({ busy: false }) }
  },
  reset: () => set({ profile: null, cart: null, cartOpen: false }),
}))

export const cartCount = (c: CartView | null) => (c?.items || []).reduce((s, i) => s + i.quantity, 0)

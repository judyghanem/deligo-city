export type Role = 'customer' | 'partner' | 'rider' | 'admin'

export interface SessionUser { id: number; role: Role; name: string; username?: string }

export interface Zone { zone_id: number; zone_name: string; delivery_fee: number }

export interface CityBusiness {
  business_id: number
  business_name: string
  description: string | null
  link_website: string | null
  business_type: 'Restaurant' | 'Pharmacy'
  cuisine_type: string | null
  food_category: string | null
  pharmacy_type: string | null
  zone_id: number
  zone_name: string
  delivery_fee: number
  status: 'Active' | 'Pending' | 'Suspended'
  opening_hour: string
  closing_hour: string
  is_open_now: boolean
  expected_delivery_time: number
  avg_rating: number | null
  ratings_count: number
  available_products: number
}

export interface MenuItem {
  product_id: number
  product_name: string
  description: string | null
  category: string
  price: number
  discount_amount: number
  final_price: number
  is_available: boolean
}

export interface Review { feedback_id: number; headline: string; description: string | null; rating: number; feedback_date: string; reviewer: string }

export interface BusinessDetails extends Omit<CityBusiness, 'business_name' | 'available_products' | 'ratings_count'> {
  business_name: string
  number_of_ratings: number
  phones: string[]
  menu: MenuItem[]
  reviews: Review[]
  available_product_ids: number[]
}

export interface CustomerProfile {
  customer_id: number
  customer_name: string
  account_status: string
  wallet_balance: number
  active_address_id: number | null
  active_address: string | null
  active_zone_id: number | null
  active_zone: string | null
}

export interface CartItem {
  product_id: number
  product_name: string
  business_id: number
  business_name: string
  quantity: number
  notes: string | null
  unit_price: number
  line_total: number
  is_available: boolean
}

export interface CartView { cart_id: number | null; items: CartItem[]; profile: CustomerProfile | null; zone_delivery_fee: number | null }

export interface Voucher { voucher_id: number; promo_code: string; is_percentage: boolean; amount: number; expiry_date: string }
export interface Card { card_id: number; card_holder_name: string; last_four_digits: string; expiration_date: string }
export interface Address { address_id: number; description: string; zone_id: number; zone_name: string; is_active: boolean }

export interface ApiResult { ok: boolean; code?: number; message: string; field?: string }

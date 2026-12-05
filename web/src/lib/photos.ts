// Photos for businesses and products. The database has no image column, so each record is
// matched to a free Unsplash photo (Unsplash License: free to use, no permission needed) by its
// name first, then its category / cuisine / type. Unknown items fall back to a category photo,
// so products a partner adds later still get a fitting picture.
import type { CityBusiness } from './types'

const U = (id: string, w: number, h?: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}` : ''}&q=72`

const P = {
  kosharyBowl: '1775181180462-18b20da9340e',
  kosharySpoon: '1779592639268-acee1edc1133',
  ricePudding: '1649006970595-dd4809f4b0e2',
  feteer: '1591538001662-0d5a25234305',
  hawawshi: '1589828271574-1109236edcda',
  tiramisu: '1768225385872-03945d45a0d3',
  margherita: '1574071318508-1cdbab80d002',
  pepperoni: '1534308983496-4fabb1a015ee',
  pizza: '1565299624946-b28f40a0ae38',
  salmonRoll: '1579584425555-c3ce17fd4351',
  sushi: '1611143669185-af224c5e3252',
  soup: '1680137248903-7af5d51a3350',
  matcha: '1752230343681-9ef27ef18a04',
  iceCream: '1724805053558-aea1220afbfa',
  mixedGrill: '1555939594-58d7cb561ad1',
  grill: '1599487488170-d11ec9c172f0',
  wrap: '1748955308143-5055af50bba6',
  sandwich: '1683989415611-b16388df4b09',
  burger: '1568901346375-23c9450c58cd',
  pills: '1607619056574-7b8d3ee536b2',
  pillsPile: '1631549916768-4119b2e5f926',
  vitamin: '1723951174326-2a97221d3b7f',
  sanitizer: '1608564348103-2b78891150cf',
  masks: '1614290501125-d72aeb735c10',
  pistachio: '1778447812923-88a9e3e6b567',
  cake: '1761637604927-e3656dc81383',
  orientalPastry: '1521791697570-e1f13d0b81d0',
  egyptianTable: '1661994215679-cde7c2c5c060',
  egyptianSpread: '1682862279256-b2a9e4f3d22c',
  asianTable: '1504674900247-0877df9cc836',
  pizzaOven: '1622880833523-7cf1c0bd4296',
  sushiNeon: '1639650538773-ffe1d8ad9d3f',
  pharmacy: '1758573467057-955f803660a9',
  apothecary: '1760307837671-63ee641f9f1c',
  charcoal: '1597354060917-2c56d7467f73',
  restaurant: '1770736929333-4fb8cd5a1657',
  nightCafe: '1579027989536-b7b1f875659b',
  lamps: '1552960226-639240203497',
} as const

type Rule = [RegExp, string]

// Product name / description first (most specific), then category.
const PRODUCT_RULES: Rule[] = [
  [/koshar[yi].*small|small.*koshar/i, P.kosharySpoon],
  [/koshar[yi]/i, P.kosharyBowl],
  [/rice pudding|roz bel|rice/i, P.ricePudding],
  [/feteer|fteer|pastry|croissant/i, P.feteer],
  [/hawawshi/i, P.hawawshi],
  [/tiramisu/i, P.tiramisu],
  [/margherita|margarita/i, P.margherita],
  [/pepperoni/i, P.pepperoni],
  [/pizza/i, P.pizza],
  [/salmon|maki|roll/i, P.salmonRoll],
  [/sushi|sashimi|nigiri/i, P.sushi],
  [/soup|ramen|miso/i, P.soup],
  [/green tea|matcha/i, P.matcha],
  [/ice cream|gelato/i, P.iceCream],
  [/mixed grill|platter/i, P.mixedGrill],
  [/kofta|shawarma|wrap/i, P.wrap],
  [/sandwich|sub\b/i, P.sandwich],
  [/burger/i, P.burger],
  [/kebab|grill|chicken|steak|meat/i, P.grill],
  [/panadol|paracetamol|ibuprofen|aspirin|pain/i, P.pills],
  [/vitamin|supplement|omega/i, P.vitamin],
  [/sanitizer|sanitiser|soap|wash/i, P.sanitizer],
  [/mask/i, P.masks],
  [/baklava|kunafa|konafa|basbousa|qatayef|pistachio/i, P.pistachio],
  [/cake|brownie|cheesecake/i, P.cake],
]

const CATEGORY_RULES: Rule[] = [
  [/dessert|sweet/i, P.cake],
  [/grill/i, P.grill],
  [/hygiene|personal care/i, P.sanitizer],
  [/pain/i, P.pills],
  [/vitamin/i, P.vitamin],
  [/pizza/i, P.pizza],
  [/sandwich/i, P.sandwich],
  [/soup/i, P.soup],
  [/sushi/i, P.sushi],
  [/main/i, P.egyptianTable],
  [/medic|pharm|drug/i, P.pillsPile],
]

const pick = (rules: Rule[], text: string) => rules.find(([re]) => re.test(text))?.[1]

export function productPhoto(p: { product_name: string; category?: string | null; description?: string | null }, w = 480, h = 360) {
  const id = pick(PRODUCT_RULES, p.product_name) || pick(CATEGORY_RULES, p.category || '') ||
    pick(PRODUCT_RULES, p.description || '') || P.asianTable
  return U(id, w, h)
}

type BizLike = Pick<CityBusiness, 'business_id' | 'business_name' | 'business_type'> & Partial<Pick<CityBusiness, 'cuisine_type' | 'food_category' | 'pharmacy_type' | 'description'>>

const BUSINESS_RULES: Rule[] = [
  [/koshar[yi]/i, P.egyptianSpread],
  [/pizza|italian|trattoria/i, P.pizzaOven],
  [/sushi|japan|asian/i, P.sushiNeon],
  [/sweet|dessert|bakery|patisserie|oriental/i, P.orientalPastry],
  [/grill|kebab|bbq|charcoal/i, P.charcoal],
  [/burger|american|diner/i, P.burger],
  [/egypt/i, P.egyptianTable],
  [/seafood|fish/i, P.salmonRoll],
]

/** Wide cover photo for a business card or page header. */
export function businessPhoto(b: BizLike, w = 800, h = 480) {
  if (b.business_type === 'Pharmacy') return U(b.business_id % 2 ? P.pharmacy : P.apothecary, w, h)
  const text = [b.business_name, b.cuisine_type, b.food_category, b.description].filter(Boolean).join(' ')
  return U(pick(BUSINESS_RULES, text) || P.restaurant, w, h)
}

/** Photo for a product category chip on the home page. */
export function categoryPhoto(category: string, w = 200, h = 200) {
  return U(pick(CATEGORY_RULES, category) || pick(PRODUCT_RULES, category) || P.asianTable, w, h)
}

export const HERO_PHOTO = (w = 1600) => U(P.nightCafe, w)
export const CITY_PROMO_PHOTO = (w = 1200) => U(P.lamps, w)
export const PHOTO_CREDIT = 'Photos: Unsplash (Unsplash License)'

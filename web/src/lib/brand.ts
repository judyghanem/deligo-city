// Business identity, generated from the database record (type, cuisine, category, name, id).
// The same identity drives the 3D building, its neon sign, and the logo on every 2D page,
// so a business added by a partner gets a full, consistent identity with no manual design.
import type { CityBusiness } from './types'

export type Archetype = 'trattoria' | 'izakaya' | 'souk' | 'patisserie' | 'grillhouse' | 'pharmacy' | 'bistro' | 'diner'

export interface Identity {
  archetype: Archetype
  neon: string        // sign colour
  accent: string      // trim / secondary
  facade: string      // main wall colour
  facade2: string     // secondary wall colour
  trim: string
  glass: string
  monogram: string
  shape: 'circle' | 'diamond' | 'arch' | 'hex' | 'cross' | 'shield'
  font: 'serif' | 'sans' | 'script' | 'mono'
  tagline: string
}

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
export function rand(seed: number) {
  let t = seed + 0x6d2b79f5
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const k = (s: string | null | undefined) => (s || '').toLowerCase()

export function archetypeOf(b: Pick<CityBusiness, 'business_type' | 'cuisine_type' | 'food_category' | 'business_name' | 'business_id'>): Archetype {
  if (b.business_type === 'Pharmacy') return 'pharmacy'
  const c = k(b.cuisine_type); const f = k(b.food_category); const n = k(b.business_name)
  if (/dessert|sweet|bakery|pastry|cake|ice|konafa|café|cafe|coffee/.test(f + ' ' + n)) return 'patisserie'
  if (/ital|pizza|pasta|mediterr/.test(c + ' ' + f)) return 'trattoria'
  if (/japan|sushi|asian|chinese|korean|thai|ramen|seafood/.test(c + ' ' + f) && !/grill/.test(f)) return 'izakaya'
  if (/grill|bbq|kebab|steak|meat|burger/.test(f + ' ' + n)) return 'grillhouse'
  if (/egypt|arab|leban|syri|turk|middle|oriental|koshary|fast food|street/.test(c + ' ' + f)) return 'souk'
  if (/french|bistro|european|fine/.test(c + ' ' + f)) return 'bistro'
  const pool: Archetype[] = ['bistro', 'diner', 'souk', 'trattoria']
  return pool[hash(String(b.business_id)) % pool.length]
}

const PALETTES: Record<Archetype, Omit<Identity, 'archetype' | 'monogram'>[]> = {
  trattoria: [
    { neon: '#ffb54a', accent: '#e86a4f', facade: '#b8735a', facade2: '#d9a27a', trim: '#f1e2c4', glass: '#ffcf8a', shape: 'arch', font: 'serif', tagline: 'Wood-fired · Since tonight' },
    { neon: '#ff7a6b', accent: '#5a8f6a', facade: '#c88a5c', facade2: '#e7c08f', trim: '#f4e6cc', glass: '#ffd196', shape: 'arch', font: 'script', tagline: 'Cucina di quartiere' },
  ],
  izakaya: [
    { neon: '#ff5fa2', accent: '#ff3b3b', facade: '#2a1f1d', facade2: '#4a3427', trim: '#c9a56b', glass: '#ffb98a', shape: 'circle', font: 'sans', tagline: 'Counter · Lanterns · Late' },
    { neon: '#3fe0f0', accent: '#ff5d5d', facade: '#1f2228', facade2: '#3d342c', trim: '#d1b07a', glass: '#ffc79a', shape: 'circle', font: 'sans', tagline: 'Omakase after dark' },
  ],
  souk: [
    { neon: '#ffb54a', accent: '#3fe0f0', facade: '#b69a72', facade2: '#d5bf98', trim: '#7a5532', glass: '#ffc46b', shape: 'shield', font: 'serif', tagline: 'Cairo classics' },
    { neon: '#e8c27a', accent: '#5ef2b0', facade: '#a48661', facade2: '#cbb089', trim: '#6b4a2c', glass: '#ffbf63', shape: 'shield', font: 'serif', tagline: 'Street food, refined' },
  ],
  patisserie: [
    { neon: '#ff5fa2', accent: '#8b7cf6', facade: '#e8bfc6', facade2: '#f6dfe1', trim: '#fff6ef', glass: '#ffd9e6', shape: 'circle', font: 'script', tagline: 'Sugar & syrup' },
    { neon: '#8b7cf6', accent: '#ff9ac4', facade: '#b9dccf', facade2: '#e4f2ec', trim: '#fffaf2', glass: '#ffe7c9', shape: 'circle', font: 'script', tagline: 'Fresh every night' },
  ],
  grillhouse: [
    { neon: '#ff7a3d', accent: '#ffb54a', facade: '#3a2a24', facade2: '#5b3f31', trim: '#c27a3a', glass: '#ff9a4a', shape: 'hex', font: 'sans', tagline: 'Charcoal & smoke' },
    { neon: '#ffb54a', accent: '#ff5d3d', facade: '#2e2a2a', facade2: '#4d3a33', trim: '#b8863f', glass: '#ffa456', shape: 'hex', font: 'sans', tagline: 'Fire-kissed' },
  ],
  pharmacy: [
    { neon: '#5ef2b0', accent: '#3fe0f0', facade: '#e9edf0', facade2: '#c9d3db', trim: '#9fb0be', glass: '#cfefff', shape: 'cross', font: 'sans', tagline: 'Open for you' },
    { neon: '#3fe0f0', accent: '#5ef2b0', facade: '#dde4ea', facade2: '#b7c4cf', trim: '#8a9cab', glass: '#c8ebff', shape: 'cross', font: 'sans', tagline: 'Care, delivered' },
  ],
  bistro: [
    { neon: '#e8c27a', accent: '#8b7cf6', facade: '#1b2233', facade2: '#2b3448', trim: '#c9a86a', glass: '#ffd08a', shape: 'diamond', font: 'serif', tagline: 'Maison du soir' },
    { neon: '#8b7cf6', accent: '#e8c27a', facade: '#232232', facade2: '#373548', trim: '#b8a173', glass: '#ffcf96', shape: 'diamond', font: 'serif', tagline: 'Small plates, big night' },
  ],
  diner: [
    { neon: '#3fe0f0', accent: '#ff5fa2', facade: '#2a3550', facade2: '#40507a', trim: '#d6dde8', glass: '#ffe0a6', shape: 'circle', font: 'mono', tagline: 'Always on' },
    { neon: '#b45cff', accent: '#3fe0f0', facade: '#261f3d', facade2: '#3a2f5c', trim: '#cfc6ea', glass: '#ffd9a0', shape: 'hex', font: 'mono', tagline: 'Neon kitchen' },
  ],
}

export function monogramOf(name: string) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !/^(the|el|al|and|of|&)$/i.test(w))
  if (!words.length) return name.slice(0, 2).toUpperCase()
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

const cache = new Map<string, Identity>()
export function identityOf(b: Pick<CityBusiness, 'business_type' | 'cuisine_type' | 'food_category' | 'business_name' | 'business_id'>): Identity {
  const key = `${b.business_id}|${b.business_name}|${b.cuisine_type}|${b.food_category}|${b.business_type}`
  const hit = cache.get(key); if (hit) return hit
  const archetype = archetypeOf(b)
  const options = PALETTES[archetype]
  const pal = options[hash(b.business_name) % options.length]
  const id: Identity = { archetype, monogram: monogramOf(b.business_name), ...pal }
  cache.set(key, id)
  return id
}

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  trattoria: 'Trattoria', izakaya: 'Izakaya', souk: 'Cairo kitchen', patisserie: 'Patisserie',
  grillhouse: 'Grill house', pharmacy: 'Pharmacy', bistro: 'Bistro', diner: 'Diner',
}

/** A full CSS/canvas font string for a business's sign style. */
export function signFont(font: Identity['font'], px: number) {
  switch (font) {
    case 'serif': return `400 ${px}px 'Instrument Serif', Georgia, serif`
    case 'script': return `italic 400 ${px}px 'Instrument Serif', Georgia, serif`
    case 'mono': return `700 ${px * 0.78}px 'JetBrains Mono Variable', monospace`
    default: return `800 ${px * 0.74}px 'Manrope Variable', system-ui, sans-serif`
  }
}

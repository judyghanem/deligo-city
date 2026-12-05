// Procedural textures drawn on canvases: no image downloads, tiny bundle, sharp at any size.
import * as THREE from 'three'
import { rand, signFont, type Identity } from '../lib/brand'

const cache = new Map<string, THREE.Texture>()

function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return [c, c.getContext('2d')!] as const
}

function finish(c: HTMLCanvasElement, opts: { repeat?: [number, number]; srgb?: boolean; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c)
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = opts.aniso ?? 4
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat) }
  t.needsUpdate = true
  return t
}

function cached(key: string, make: () => THREE.Texture) {
  let t = cache.get(key)
  if (!t) { t = make(); cache.set(key, t) }
  return t
}

// ---------- Neon sign: the business name in its identity font, with a soft inner glow ----------
export function signTexture(text: string, id: Identity, opts: { dim?: boolean; sub?: string } = {}) {
  return cached(`sign|${text}|${id.neon}|${id.font}|${opts.dim}|${opts.sub}`, () => {
    const [c, g] = canvas(1024, 256)
    let px = 150
    g.font = signFont(id.font, px)
    while (g.measureText(text).width > 900 && px > 40) { px -= 6; g.font = signFont(id.font, px) }
    g.textAlign = 'center'; g.textBaseline = 'middle'
    const y = opts.sub ? 112 : 132
    if (!opts.dim) {
      g.shadowColor = id.neon; g.shadowBlur = 28
      g.fillStyle = id.neon; g.fillText(text, 512, y)
      g.shadowBlur = 8; g.fillStyle = '#ffffff'; g.globalAlpha = 0.55; g.fillText(text, 512, y); g.globalAlpha = 1
    } else {
      g.fillStyle = '#3a4058'; g.fillText(text, 512, y)
    }
    if (opts.sub) {
      g.shadowBlur = 0; g.font = `700 30px 'JetBrains Mono Variable', monospace`
      g.fillStyle = opts.dim ? '#4a5170' : id.accent
      g.fillText(opts.sub.toUpperCase().split('').join(' '), 512, 214)
    }
    return finish(c)
  })
}

// ---------- Round logo disc for blade signs ----------
export function logoTexture(id: Identity) {
  return cached(`logo|${id.monogram}|${id.neon}|${id.shape}|${id.font}`, () => {
    const [c, g] = canvas(256, 256)
    g.fillStyle = '#0b1124'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill()
    g.lineWidth = 10; g.strokeStyle = id.neon; g.shadowColor = id.neon; g.shadowBlur = 18
    g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.stroke()
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = id.neon
    if (id.shape === 'cross') {
      g.fillRect(104, 58, 48, 140); g.fillRect(58, 104, 140, 48)
    } else {
      g.font = signFont(id.font, 120); g.fillText(id.monogram, 128, 138)
    }
    return finish(c)
  })
}

// ---------- Facade with windows (colour map) + which windows are lit (emissive map) ----------
export function facadeTextures(seed: number, floors: number, wall: string, glass: string, style: 'grid' | 'tall' | 'band' = 'grid') {
  const key = `facade|${seed}|${floors}|${wall}|${glass}|${style}`
  const color = cached(key + '|c', () => {
    const [c, g] = canvas(256, 64 * floors)
    drawFacade(g, 256, 64 * floors, seed, floors, wall, glass, style, false)
    return finish(c)
  })
  const emissive = cached(key + '|e', () => {
    const [c, g] = canvas(256, 64 * floors)
    drawFacade(g, 256, 64 * floors, seed, floors, wall, glass, style, true)
    return finish(c)
  })
  return { color, emissive }
}

function drawFacade(g: CanvasRenderingContext2D, w: number, h: number, seed: number, floors: number, wall: string, glass: string,
  style: 'grid' | 'tall' | 'band', emissive: boolean) {
  const r = rand(seed)
  g.fillStyle = emissive ? '#000' : wall
  g.fillRect(0, 0, w, h)
  if (!emissive) {
    // subtle plaster / panel variation
    for (let i = 0; i < 220; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + r() * 0.03})`
      g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3)
    }
    for (let f = 1; f < floors; f++) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, f * 64 - 2, w, 3) }
  }
  const cols = style === 'tall' ? 3 : style === 'band' ? 1 : 4
  for (let f = 0; f < floors; f++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const cw = w / cols
      const x = cIdx * cw + (style === 'band' ? 10 : cw * 0.2)
      const ww = style === 'band' ? w - 20 : cw * 0.6
      const y = f * 64 + 14
      const hh = style === 'tall' ? 44 : 34
      const lit = r() < 0.55
      const warm = r() < 0.8
      if (emissive) {
        if (!lit) continue
        const a = 0.45 + r() * 0.55
        g.fillStyle = warm ? `rgba(255,${170 + Math.floor(r() * 40)},${90 + Math.floor(r() * 50)},${a})` : `rgba(150,210,255,${a * 0.8})`
        g.fillRect(x, y, ww, hh)
        // a curtain / silhouette inside some windows
        if (r() < 0.35) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + ww * (0.15 + r() * 0.5), y + hh * 0.3, ww * 0.18, hh * 0.7) }
      } else {
        g.fillStyle = '#0d1220'; g.fillRect(x - 3, y - 3, ww + 6, hh + 6)
        g.fillStyle = lit ? glass : '#1b2236'; g.fillRect(x, y, ww, hh)
        g.fillStyle = 'rgba(0,0,0,.35)'
        if (style !== 'band') { g.fillRect(x + ww / 2 - 1, y, 2, hh); g.fillRect(x, y + hh / 2 - 1, ww, 2) }
      }
    }
  }
}

// ---------- Wet asphalt: dark speckled base + a roughness map with puddles ----------
export function asphaltTextures() {
  const color = cached('asphalt|c', () => {
    const [c, g] = canvas(512, 512)
    g.fillStyle = '#16181f'; g.fillRect(0, 0, 512, 512)
    const r = rand(7)
    for (let i = 0; i < 9000; i++) {
      const v = 20 + Math.floor(r() * 30)
      g.fillStyle = `rgba(${v},${v + 2},${v + 8},${0.25 + r() * 0.4})`
      g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2)
    }
    for (let i = 0; i < 14; i++) { // cracks / patch seams
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1 + r() * 1.5
      g.beginPath(); let x = r() * 512; let y = r() * 512; g.moveTo(x, y)
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y) }
      g.stroke()
    }
    return finish(c, { repeat: [1, 1] })
  })
  const rough = cached('asphalt|r', () => {
    const [c, g] = canvas(512, 512)
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, 512, 512)
    const r = rand(11)
    for (let i = 0; i < 26; i++) {
      const x = r() * 512; const y = r() * 512; const rad = 20 + r() * 70
      const grd = g.createRadialGradient(x, y, 0, x, y, rad)
      grd.addColorStop(0, 'rgba(10,10,10,.95)'); grd.addColorStop(0.6, 'rgba(40,40,40,.6)'); grd.addColorStop(1, 'rgba(200,200,200,0)')
      g.fillStyle = grd; g.beginPath(); g.ellipse(x, y, rad * (1 + r()), rad, r() * 3, 0, Math.PI * 2); g.fill()
    }
    return finish(c, { srgb: false, repeat: [1, 1] })
  })
  return { color, rough }
}

// ---------- Sidewalk paving ----------
export function pavingTexture() {
  return cached('paving', () => {
    const [c, g] = canvas(256, 256)
    g.fillStyle = '#2a2f3d'; g.fillRect(0, 0, 256, 256)
    const r = rand(3)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const ox = (y % 2) * 32
      const v = 40 + Math.floor(r() * 14)
      g.fillStyle = `rgb(${v},${v + 4},${v + 14})`
      g.fillRect(x * 64 + ox + 1, y * 32 + 1, 62, 30)
    }
    return finish(c, { repeat: [1, 1] })
  })
}

// ---------- Soft round light pool for lamps and storefronts (additive) ----------
export function glowTexture() {
  return cached('glow', () => {
    const [c, g] = canvas(256, 256)
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.55)')
    grd.addColorStop(0.6, 'rgba(255,255,255,.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256)
    return finish(c, { srgb: false })
  })
}

// ---------- Mashrabiya lattice (alpha mask) ----------
export function latticeTexture() {
  return cached('lattice', () => {
    const [c, g] = canvas(256, 256)
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256)
    g.strokeStyle = '#fff'; g.lineWidth = 7
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 64 + 32; const cy = y * 64 + 32
      g.beginPath()
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const rr = k % 2 ? 14 : 28; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) }
      g.closePath(); g.stroke()
      g.strokeRect(x * 64 + 2, y * 64 + 2, 60, 60)
    }
    return finish(c, { srgb: false, repeat: [2, 2] })
  })
}

// ---------- Roller shutter ----------
export function shutterTexture() {
  return cached('shutter', () => {
    const [c, g] = canvas(128, 128)
    for (let y = 0; y < 128; y += 8) {
      g.fillStyle = '#4b5165'; g.fillRect(0, y, 128, 6)
      g.fillStyle = '#2a2e3b'; g.fillRect(0, y + 6, 128, 2)
    }
    return finish(c, { repeat: [3, 2] })
  })
}

// ---------- Awning stripes ----------
export function stripeTexture(a: string, b: string) {
  return cached(`stripe|${a}|${b}`, () => {
    const [c, g] = canvas(128, 16)
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 16, 0, 16, 16) }
    return finish(c)
  })
}

// ---------- Text label (district gates, street signs) ----------
export function labelTexture(text: string, color: string, sub?: string) {
  return cached(`label|${text}|${color}|${sub}`, () => {
    const [c, g] = canvas(1024, 192)
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = `800 92px 'Manrope Variable', sans-serif`
    let size = 92
    while (g.measureText(text.toUpperCase()).width > 940 && size > 40) { size -= 4; g.font = `800 ${size}px 'Manrope Variable', sans-serif` }
    g.shadowColor = color; g.shadowBlur = 24; g.fillStyle = color
    g.fillText(text.toUpperCase(), 512, sub ? 80 : 96)
    if (sub) { g.shadowBlur = 0; g.font = `600 30px 'JetBrains Mono Variable', monospace`; g.fillStyle = '#c9c3b4'; g.fillText(sub.toUpperCase(), 512, 158) }
    return finish(c)
  })
}

// ---------- Background tower windows ----------
export function towerTexture(variant: number) {
  return cached(`tower|${variant}`, () => {
    const [c, g] = canvas(128, 256)
    g.fillStyle = '#0c111e'; g.fillRect(0, 0, 128, 256)
    const r = rand(100 + variant)
    for (let y = 4; y < 256; y += 10) for (let x = 4; x < 128; x += 12) {
      if (r() < 0.32) {
        const warm = r() < 0.7
        g.fillStyle = warm ? `rgba(255,190,120,${0.35 + r() * 0.6})` : `rgba(140,200,255,${0.3 + r() * 0.5})`
        g.fillRect(x, y, 8, 6)
      }
    }
    return finish(c, { repeat: [1, 1] })
  })
}

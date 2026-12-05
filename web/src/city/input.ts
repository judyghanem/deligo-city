// Shared input state: keyboard, on-screen joystick (mobile) and camera drag.
export const input = {
  keys: new Set<string>(),
  joy: { x: 0, y: 0, active: false },
  look: { dx: 0, dy: 0 },
  zoom: 0,
  interact: 0,          // incremented on E / Enter / the on-screen button
  lastLook: 0,          // time of the last manual camera move
}

const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'])

function typing(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

export function attachKeyboard() {
  const down = (e: KeyboardEvent) => {
    if (typing(e)) return
    const k = e.key.toLowerCase()
    if (MOVE_KEYS.has(k)) { input.keys.add(k); if (k.startsWith('arrow')) e.preventDefault() }
    if ((k === 'e' || k === 'enter') && !e.repeat) input.interact++
  }
  const up = (e: KeyboardEvent) => { input.keys.delete(e.key.toLowerCase()) }
  const blur = () => input.keys.clear()
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
}

/** Drag anywhere on the 3D view to turn the camera; wheel / pinch to zoom. */
export function attachLook(el: HTMLElement) {
  let dragging = false; let lx = 0; let ly = 0; let pointerId = -1
  const pinch = new Map<number, { x: number; y: number }>()
  let pinchDist = 0
  const down = (e: PointerEvent) => {
    pinch.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.size === 2) { const [a, b] = [...pinch.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); dragging = false; return }
    dragging = true; pointerId = e.pointerId; lx = e.clientX; ly = e.clientY
  }
  const move = (e: PointerEvent) => {
    if (pinch.has(e.pointerId)) pinch.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.size === 2) {
      const [a, b] = [...pinch.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y)
      input.zoom += (pinchDist - d) * 0.02; pinchDist = d; return
    }
    if (!dragging || e.pointerId !== pointerId) return
    input.look.dx += e.clientX - lx; input.look.dy += e.clientY - ly
    lx = e.clientX; ly = e.clientY; input.lastLook = performance.now()
  }
  const up = (e: PointerEvent) => { pinch.delete(e.pointerId); if (e.pointerId === pointerId) dragging = false }
  const wheel = (e: WheelEvent) => { input.zoom += Math.sign(e.deltaY) * 0.8; e.preventDefault() }
  el.addEventListener('pointerdown', down)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
  el.addEventListener('wheel', wheel, { passive: false })
  return () => {
    el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel)
  }
}

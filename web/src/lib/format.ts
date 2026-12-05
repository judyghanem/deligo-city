// Formatting helpers. Dates from the API are Cairo wall-clock strings "YYYY-MM-DDTHH:mm:ss".
export const egp = (n: number | null | undefined) =>
  n == null ? '—' : `${Number(n).toLocaleString('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`

export const egpShort = (n: number | null | undefined) =>
  n == null ? '—' : `${Number(n).toLocaleString('en-EG', { maximumFractionDigits: 2 })}`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function dateTime(s: string | null | undefined) {
  if (!s) return '—'
  const [d, t] = s.split('T')
  const [y, m, day] = d.split('-').map(Number)
  return `${day} ${MONTHS[m - 1]} ${y}${t ? ` · ${t.slice(0, 5)}` : ''}`
}
export function date(s: string | null | undefined) {
  if (!s) return '—'
  const [y, m, day] = s.slice(0, 10).split('-').map(Number)
  return `${day} ${MONTHS[m - 1]} ${y}`
}
export const time = (s: string | null | undefined) => (s ? (s.includes('T') ? s.split('T')[1].slice(0, 5) : s.slice(0, 5)) : '—')

export function hours(open: string, close: string) {
  if (open === close) return 'Open 24 hours'
  return `${open.slice(0, 5)} – ${close.slice(0, 5)}`
}

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const daysAgoISO = (n: number) => {
  const d = new Date(Date.now() - n * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const rating = (r: number | null | undefined) => (r == null ? 'New' : Number(r).toFixed(1))

export function minutesUntil(target: string | null, now: string) {
  if (!target) return null
  const a = new Date(target + 'Z').getTime(); const b = new Date(now + 'Z').getTime()
  return Math.max(0, Math.round((a - b) / 60000))
}

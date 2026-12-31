/** Number / date formatting shared by the usage card and the analytics views. */

export function compact(n: number): string {
  if (!Number.isFinite(n)) return Number.isNaN(n) ? '0' : n > 0 ? '∞' : '-∞'
  // A value that rounds up to the next unit (999_999 -> "1000K") is shown in that unit ("1.0M").
  if (n >= 999_950_000) return `${(n / 1e9).toFixed(n >= 9.995e9 ? 0 : 2)}B`
  if (n >= 999_500) return `${(n / 1e6).toFixed(n >= 9.95e6 ? 0 : 1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 9950 ? 0 : 1)}K`
  return String(Math.round(n))
}

export function usd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–'
  if (n >= 1000) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`
  return `$${n.toFixed(2)}`
}

export function percent(share: number): string {
  if (!Number.isFinite(share)) return '–'
  if (share > 0 && share < 0.001) return '<0.1%'
  return `${(share * 100).toFixed(1)}%`
}

/** "2026-10-30" -> "Oct 30" */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** "Fri 03:24"; the date is added when it is more than five days away. */
export function weekdayTime(ms: number, now = Date.now()): string {
  if (!Number.isFinite(ms) || Number.isNaN(new Date(ms).getTime())) return '–'
  const d = new Date(ms)
  const day = d.toLocaleDateString(undefined, { weekday: 'short' })
  const date = Math.abs(ms - now) > 5 * 86_400_000 ? ` ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${day}${date} ${time}`
}

/** "8h", "1d 15h", "40m" */
export function span(ms: number): string {
  const mins = Number.isFinite(ms) ? Math.max(0, Math.round(ms / 60_000)) : 0
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  if (h < 48) return `${h}h${mins % 60 >= 30 && h < 10 ? ' 30m' : ''}`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

/**
 * "Claude & GPT (shared) · 5-hour" -> { head: "Claude & GPT (shared)", tail: "5-hour" }.
 * The tail is what tells sibling windows apart, so lists show it first and never let it be cut off.
 */
export function splitLabel(label: string): { head: string; tail: string } {
  const i = label.lastIndexOf(' · ')
  if (i <= 0 || i + 3 >= label.length) return { head: '', tail: label }
  return { head: label.slice(0, i), tail: label.slice(i + 3) }
}

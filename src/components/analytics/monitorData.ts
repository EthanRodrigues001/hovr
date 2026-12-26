/**
 * Monitor math: recent burn rate from the saved readings, and where a limit goes from here
 * if that rate holds, resets included. Pure, so it is tested without a DOM.
 */
import type { UsageSample, UsageWindow } from '../../../shared/usage'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

export interface Point {
  t: number
  v: number
}

/** Used % gained between `from` and `to` (readings ascending). A reset is a drop, not negative use. */
export function gained(readings: UsageSample[], from: number, to: number): number {
  let sum = 0
  for (let i = 1; i < readings.length; i++) {
    const a = readings[i - 1]
    const b = readings[i]
    const overlap = Math.min(to, b.t) - Math.max(from, a.t)
    if (overlap > 0 && b.used > a.used) sum += ((b.used - a.used) * overlap) / (b.t - a.t)
  }
  return sum
}

/** Used % per ms over the last `hours`; null when under 15 minutes of readings exist. */
export function recentRate(readings: UsageSample[], now: number, hours: number): number | null {
  if (!readings.length) return null
  const from = Math.max(now - hours * HOUR, readings[0].t)
  return now - from < HOUR / 4 ? null : gained(readings, from, now) / (now - from)
}

/** When `left` % hits zero at `rate` (% per ms), if that is before the reset. */
export function runsOut(left: number, rate: number, now: number, reset: number): number | null {
  if (left <= 0) return now
  const at = rate > 0 ? now + left / rate : Infinity
  return at < reset ? at : null
}

/** Remaining % from now to `until`: falls at `rate`, jumps back to 100 at every reset. */
export function ahead(left: number, rate: number, now: number, resetsAt: number, length: number, until: number): Point[] {
  const points: Point[] = [{ t: now, v: left }]
  let reset = resetsAt
  while (length > 0 && reset <= now) reset += length
  let t = now
  let v = left
  for (let i = 0; i < 200 && t < until; i++) {
    const end = Math.min(reset, until)
    const after = v - rate * (end - t)
    if (after <= 0 && rate > 0) points.push({ t: t + v / rate, v: 0 })
    v = Math.max(0, after)
    points.push({ t: end, v })
    t = end
    if (t === reset && t < until) {
      v = 100
      points.push({ t, v })
      reset += length
    }
  }
  return points
}

/** Readings as remaining %, with a reset drawn as a straight step up. */
export function leftPoints(readings: UsageSample[]): Point[] {
  const out: Point[] = []
  readings.forEach((r, i) => {
    const prev = readings[i - 1]
    if (prev && r.used < prev.used) out.push({ t: r.t, v: 100 - prev.used })
    out.push({ t: r.t, v: 100 - r.used })
  })
  return out
}

/** Past % per hour, one value per `bucket`, only where readings exist. */
export function drainPoints(readings: UsageSample[], from: number, to: number, bucket: number): Point[] {
  const out: Point[] = []
  if (!readings.length) return out
  for (let a = Math.max(from, readings[0].t); a < to; a += bucket) {
    const b = Math.min(to, a + bucket)
    out.push({ t: (a + b) / 2, v: gained(readings, a, b) / ((b - a) / HOUR) })
  }
  return out
}

export type Span = 'session' | 'weekly'

/** The window of a tool that the Session / Weekly switch shows. */
export function pickWindow(windows: UsageWindow[], span: Span): UsageWindow | null {
  // shortcut: only the first matching window per tool is charted; Forecast lists them all
  const mins = (w: UsageWindow) => w.windowDurationMins ?? 0
  // the length decides when it is known: a 7-day window labelled "session" is still weekly
  const short = (w: UsageWindow) => (mins(w) ? mins(w) <= 1440 : w.kind === 'session')
  if (span === 'session') return windows.find(short) ?? null
  const long = windows.filter((w) => !short(w))
  return long.find((w) => w.kind === 'weekly') ?? long.find((w) => w.kind === 'monthly') ?? long[0] ?? null
}

/** How much time to show each side of now, the axis step and the drain-rate bucket. */
export function axisOf(length: number): { half: number; tick: number; bucket: number } {
  if (length <= DAY) return { half: 12 * HOUR, tick: 3 * HOUR, bucket: HOUR / 2 }
  if (length <= 8 * DAY) return { half: 3.5 * DAY, tick: DAY, bucket: 3 * HOUR }
  return { half: 15 * DAY, tick: 5 * DAY, bucket: 12 * HOUR }
}

/** Cells per row: threes padded with twos, so no slot is empty and no chart is left alone. */
export function split(n: number): number[] {
  if (n < 4) return n > 0 ? [n] : []
  if (n === 4) return [2, 2]
  const threes = (count: number) => new Array<number>(count / 3).fill(3)
  if (n % 3 === 0) return threes(n)
  return n % 3 === 2 ? [...threes(n - 2), 2] : [...threes(n - 4), 2, 2]
}

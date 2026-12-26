/**
 * Timeline's date and layout maths, kept free of React so it can be tested: limit windows,
 * their resets and run-outs, the 24-hour strip's markers, and the calendar / activity grids.
 */
import { forecastOf } from '../../../shared/forecast'
import type { HistoryDay, HistoryProvider, HistoryReport } from '../../../shared/history'
import type { ProviderId, ProviderStatus, UsageLimits } from '../../../shared/usage'
import { clampPercent } from '../../../shared/usageMath'
import { PROVIDER_META } from '../../lib/providers'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
const WEEK = 7 * DAY

export interface TLimit {
  key: string
  provider: ProviderId
  /** Tool name, e.g. "Cursor". */
  tool: string
  /** Window name without the tool name repeated, e.g. "Models". */
  name: string
  used: number
  startsAt: number
  resetsAt: number
  /** When the allowance hits 100% before the reset; "now" or earlier when already full. */
  runOutAt: number | null
}

export interface TEvent {
  limit: TLimit
  at: number
  kind: 'reset' | 'runout' | 'repeat'
}

/** Every limit of every shown tool that has a usable reset time and window length. */
export function limitsOf(providers: ProviderStatus[], usage: Partial<Record<ProviderId, UsageLimits>>, now: number): TLimit[] {
  const out: TLimit[] = []
  for (const p of providers) {
    if (!p.enabled || !p.installed || !p.supportsLimits) continue
    const tool = PROVIDER_META[p.id].short
    for (const w of usage[p.id]?.windows ?? []) {
      const resetsAt = w.resetsAt ? Date.parse(w.resetsAt) : NaN
      const length = (w.windowDurationMins ?? 0) * 60_000
      if (!Number.isFinite(resetsAt) || !Number.isFinite(length) || length <= 0) continue
      const used = clampPercent(w.usedPercent)
      const f = forecastOf({ ...w, usedPercent: used }, now)
      // very early in a window the pace is too noisy to call a run-out
      const runOutAt = f && resetsAt > now && f.runOutAt !== null && (used >= 100 || f.elapsed >= 0.05) ? f.runOutAt : null
      const label = w.label.replace('Claude & GPT (shared) · ', '')
      out.push({
        key: `${p.id}:${w.id}`,
        provider: p.id,
        tool,
        name: label.startsWith(`${tool} `) ? label.slice(tool.length + 1) : label,
        used,
        startsAt: resetsAt - length,
        resetsAt,
        runOutAt
      })
    }
  }
  return out
}

/** Coming resets and run-outs, soonest first, plus the next five expected repeats of weekly limits. */
export function eventsOf(limits: TLimit[], now: number): TEvent[] {
  const out: TEvent[] = []
  for (const limit of limits) {
    if (limit.resetsAt > now) out.push({ limit, at: limit.resetsAt, kind: 'reset' })
    if (limit.runOutAt !== null && limit.runOutAt > now) out.push({ limit, at: limit.runOutAt, kind: 'runout' })
    if (limit.resetsAt > now && limit.resetsAt - limit.startsAt === WEEK) {
      for (let k = 1; k <= 5; k++) out.push({ limit, at: limit.resetsAt + k * WEEK, kind: 'repeat' })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/* ------------------------------- 24h markers ------------------------------- */

export interface Pill {
  events: TEvent[]
  /** Pixels from the start of the track to the marker's left edge. */
  left: number
  width: number
  /** How many further times (over 15 minutes apart) the marker stands for. */
  more: number
}

function boxOf(events: TEvent[], now: number, track: number): Pill {
  const tools = new Set(events.map((e) => e.limit.provider)).size
  let from = events[0].at
  let more = 0
  for (const e of events) {
    if (e.at - from > HOUR / 4) {
      from = e.at
      more++
    }
  }
  // at most three logos are drawn
  const width = 61 + 8 * (Math.min(tools, 3) - 1) + (more ? 20 : 0)
  // 11px of the marker sits before its time; near the end it slides back to stay inside the track
  const left = Math.max(-11, Math.min(((events[0].at - now) / DAY) * track - 11, track - width + 7))
  return { events, left, width, more }
}

/** Markers for a track `track` pixels wide; ones that would overlap are merged. */
export function pillsOf(events: TEvent[], now: number, track: number): Pill[] {
  const out: Pill[] = []
  for (const e of events) {
    let pill = boxOf([e], now, track)
    while (out.length && pill.left < out[out.length - 1].left + out[out.length - 1].width + 1) {
      pill = boxOf([...out.pop()!.events, ...pill.events], now, track)
    }
    out.push(pill)
  }
  return out
}

/* ---------------------------------- days ----------------------------------- */

const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** Local calendar days from today to `ms` (0 = today). Rounding absorbs 23h and 25h days. */
export const dayOf = (ms: number, now: number) => Math.round((midnight(ms) - midnight(now)) / DAY)

/** Local midnight `n` days from today. */
export function dateAt(n: number, now: number): Date {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

/** The current month as Monday-first weeks of day offsets from today; null outside the month. */
export function monthCells(now: number): Array<number | null> {
  const today = new Date(now)
  const first = new Date(today.getFullYear(), today.getMonth(), 1)
  const lead = (first.getDay() + 6) % 7
  const length = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const start = dayOf(first.getTime(), now)
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) =>
    i < lead || i >= lead + length ? null : start + i - lead
  )
}

export interface HeatWeek {
  /** Month name shown above the column, or ''. */
  label: string
  /** Monday to Sunday as day offsets; null outside the shown year. */
  days: Array<number | null>
}

/** Activity's columns: the whole current year, or the 13 weeks ending with this one. */
export function heatWeeks(now: number, year: boolean): HeatWeek[] {
  const today = new Date(now)
  const y = today.getFullYear()
  const monday = -((today.getDay() + 6) % 7)
  let start = monday - 12 * 7
  let count = 13
  if (year) {
    const jan = new Date(y, 0, 1)
    start = dayOf(jan.getTime(), now) - ((jan.getDay() + 6) % 7)
    count = Math.ceil((dayOf(new Date(y, 11, 31).getTime(), now) - start + 1) / 7)
  }
  const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' })
  return Array.from({ length: count }, (_, w) => {
    const days = Array.from({ length: 7 }, (_, k) => {
      const n = start + w * 7 + k
      return year && dateAt(n, now).getFullYear() !== y ? null : n
    })
    const a = dateAt(start + w * 7, now)
    const b = dateAt(start + w * 7 + 6, now)
    // a month is named over the week holding its 15th
    const mid = [a, b]
      .map((d) => new Date(d.getFullYear(), d.getMonth(), 15))
      .find((m) => a <= m && b >= m && (!year || m.getFullYear() === y))
    const label = mid ? month(mid) : !year && w === count - 1 && b.getDate() < 15 ? month(b) : ''
    return { label, days }
  })
}

/* --------------------------------- history --------------------------------- */

/** Day offset -> that day's cost or tokens per tool, from the history report. */
export function spendByDay(report: HistoryReport, now: number, cost: boolean): Map<number, HistoryDay['byProvider']> {
  const out = new Map<number, HistoryDay['byProvider']>()
  for (const d of report.byDay) {
    const [y, m, day] = d.date.split('-').map(Number)
    out.set(dayOf(new Date(y, m - 1, day).getTime(), now), cost ? d.costByProvider : d.byProvider)
  }
  return out
}

export function sumOf(day: HistoryDay['byProvider'] | undefined, only: ProviderId | null): number {
  if (!day) return 0
  if (only) return day[only as HistoryProvider] ?? 0
  return Object.values(day).reduce((a, v) => a + (v ?? 0), 0)
}

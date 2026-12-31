import { describe, expect, it } from 'vitest'
import {
  ahead,
  DAY,
  drainPoints,
  gained,
  HOUR,
  leftPoints,
  pickWindow,
  recentRate,
  runsOut,
  split
} from '../src/components/analytics/monitorData'
import { forecastOf } from '../shared/forecast'
import type { UsageWindow } from '../shared/usage'

const at = (h: number, used: number) => ({ t: h * HOUR, used })

describe('recent burn rate', () => {
  it('counts use and ignores the drop at a reset', () => {
    const r = [at(0, 70), at(1, 90), at(2, 5), at(3, 15)]
    expect(gained(r, 0, 3 * HOUR)).toBeCloseTo(30)
    expect(gained(r, 0.5 * HOUR, HOUR)).toBeCloseTo(10)
  })
  it('uses only the hours asked for', () => {
    const r = [at(0, 0), at(5, 50), at(6, 52)]
    expect(recentRate(r, 6 * HOUR, 1)! * HOUR).toBeCloseTo(2)
    expect(recentRate(r, 6 * HOUR, 6)! * HOUR).toBeCloseTo(52 / 6)
  })
  it('gives no rate without enough history', () => {
    expect(recentRate([], HOUR, 3)).toBeNull()
    expect(recentRate([at(1, 10)], HOUR, 3)).toBeNull()
  })
})

describe('forecast', () => {
  it('runs out only before the reset', () => {
    expect(runsOut(50, 10 / HOUR, 0, 8 * HOUR)).toBe(5 * HOUR)
    expect(runsOut(50, 10 / HOUR, 0, 4 * HOUR)).toBeNull()
    expect(runsOut(0, 0, 7, DAY)).toBe(7)
    expect(runsOut(50, 0, 0, DAY)).toBeNull()
  })
  it('stays inside 0-100 and refills at each reset', () => {
    const p = ahead(30, 20 / HOUR, 0, 2 * HOUR, 5 * HOUR, 12 * HOUR)
    expect(p.every((x) => x.v >= 0 && x.v <= 100)).toBe(true)
    expect(p.filter((x) => x.v === 100).map((x) => x.t / HOUR)).toEqual([2, 7])
    expect(p.some((x) => x.v === 0 && x.t === 1.5 * HOUR)).toBe(true)
    expect(p[p.length - 1].t).toBe(12 * HOUR)
  })
  it('skips resets already in the past and never loops on a zero length', () => {
    // resets at 1h and 6h are gone, so the next refill is 11h
    expect(ahead(40, 0, 10 * HOUR, HOUR, 5 * HOUR, 12 * HOUR).find((x) => x.v === 100)?.t).toBe(11 * HOUR)
    expect(ahead(40, 0, 10 * HOUR, HOUR, 0, 12 * HOUR).length).toBeLessThan(500)
  })
})

describe('past lines', () => {
  it('draws a reset as a step', () => {
    expect(leftPoints([at(0, 80), at(1, 10)]).map((p) => p.v)).toEqual([20, 20, 90])
  })
  it('buckets drain from the first reading', () => {
    const p = drainPoints([at(2, 0), at(4, 10)], 0, 4 * HOUR, HOUR)
    expect(p.map((x) => x.v)).toEqual([5, 5])
  })
})

describe('what each cell shows', () => {
  const w = (id: string, kind: UsageWindow['kind'], mins: number): UsageWindow => ({ id, kind, label: id, usedPercent: 0, windowDurationMins: mins })
  it('picks the session or the main long window', () => {
    const all = [w('s', 'session', 300), w('m', 'monthly', 43200), w('wk', 'weekly', 10080)]
    expect(pickWindow(all, 'session')?.id).toBe('s')
    expect(pickWindow(all, 'weekly')?.id).toBe('wk')
    expect(pickWindow([w('m', 'monthly', 43200)], 'weekly')?.id).toBe('m')
    expect(pickWindow([w('m', 'monthly', 43200)], 'session')).toBeNull()
  })
  it('fills every row for any number of tools', () => {
    for (let n = 1; n <= 13; n++) {
      const rows = split(n)
      expect(rows.reduce((a, b) => a + b, 0)).toBe(n)
      if (n > 1) expect(rows.every((c) => c === 2 || c === 3)).toBe(true)
    }
    expect(split(0)).toEqual([])
  })
})

describe('bad readings', () => {
  it('are left out instead of drawing NaN', () => {
    const base: UsageWindow = { id: 'a', kind: 'weekly', label: 'a', usedPercent: 10, resetsAt: new Date(DAY).toISOString(), windowDurationMins: 10080 }
    expect(forecastOf(base, 0)).not.toBeNull()
    expect(forecastOf({ ...base, usedPercent: Number.NaN }, 0)).toBeNull()
    expect(forecastOf({ ...base, windowDurationMins: Number.NaN }, 0)).toBeNull()
  })
})

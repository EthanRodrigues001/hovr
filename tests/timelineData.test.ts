import { describe, expect, it } from 'vitest'
import type { ProviderStatus, UsageLimits, UsageWindow } from '../shared/usage'
import {
  DAY,
  HOUR,
  dateAt,
  dayOf,
  eventsOf,
  heatWeeks,
  limitsOf,
  monthCells,
  pillsOf,
  sumOf,
  type TEvent
} from '../src/components/analytics/timelineData'

const NOW = new Date(2026, 11, 10, 20, 45).getTime()
const TRACK = 806
const iso = (ms: number) => new Date(NOW + ms).toISOString()
const status = (over: Partial<ProviderStatus> = {}): ProviderStatus => ({
  id: 'claude',
  label: 'Claude Code',
  installed: true,
  authState: 'authenticated',
  enabled: true,
  supportsLimits: true,
  ...over
})
const win = (over: Partial<UsageWindow> = {}): UsageWindow => ({
  id: 'w',
  kind: 'session',
  label: 'Session',
  usedPercent: 40,
  resetsAt: iso(2 * HOUR),
  windowDurationMins: 300,
  ...over
})
const read = (...windows: UsageWindow[]) => limitsOf([status()], { claude: { checkedAt: iso(0), windows } as UsageLimits }, NOW)

describe('limitsOf', () => {
  it('skips windows without a usable reset time or length', () => {
    expect(
      read(
        win({ resetsAt: undefined }),
        win({ resetsAt: 'garbage' }),
        win({ windowDurationMins: undefined }),
        win({ windowDurationMins: 0 }),
        win({ windowDurationMins: Number.NaN })
      )
    ).toEqual([])
  })
  it('skips tools that are off, missing or have no limits', () => {
    const usage = { claude: { checkedAt: iso(0), windows: [win()] } }
    for (const over of [{ enabled: false }, { installed: false }, { supportsLimits: false }]) {
      expect(limitsOf([status(over)], usage, NOW)).toEqual([])
    }
  })
  it('keeps used within 0-100 whatever the reading says', () => {
    const used = read(win({ usedPercent: 250 }), win({ usedPercent: -3 }), win({ usedPercent: Number.NaN })).map((l) => l.used)
    expect(used).toEqual([100, 0, 0])
  })
  it('calls a run-out only before the reset, and not in a window that just opened', () => {
    expect(read(win({ usedPercent: 90 }))[0].runOutAt).toBeGreaterThan(NOW)
    expect(read(win({ usedPercent: 10 }))[0].runOutAt).toBeNull()
    expect(read(win({ usedPercent: 9, resetsAt: iso(5 * HOUR - 8 * 60_000) }))[0].runOutAt).toBeNull()
    expect(read(win({ usedPercent: 100 }))[0].runOutAt).toBe(NOW)
    expect(read(win({ usedPercent: 100, resetsAt: iso(-HOUR) }))[0].runOutAt).toBeNull()
  })
})

describe('eventsOf', () => {
  it('drops past resets, sorts, and repeats weekly limits only', () => {
    const events = eventsOf(
      read(win({ resetsAt: iso(-HOUR) }), win({ resetsAt: iso(3 * DAY), windowDurationMins: 10080, usedPercent: 0 }), win()),
      NOW
    )
    expect(events.map((e) => e.kind)).toEqual(['reset', 'reset', 'repeat', 'repeat', 'repeat', 'repeat', 'repeat'])
    expect(events.every((e) => e.at > NOW)).toBe(true)
    expect([...events].sort((a, b) => a.at - b.at)).toEqual(events)
  })
  it('does not list a full limit as running out again', () => {
    expect(eventsOf(read(win({ usedPercent: 100 })), NOW).map((e) => e.kind)).toEqual(['reset'])
  })
})

describe('pillsOf', () => {
  const at = (hours: number, provider: TEvent['limit']['provider'] = 'claude'): TEvent => ({
    limit: { ...read(win())[0], provider },
    at: NOW + hours * HOUR,
    kind: 'reset'
  })
  const check = (events: TEvent[]) => {
    const pills = pillsOf(events, NOW, TRACK)
    expect(pills.flatMap((p) => p.events)).toEqual(events)
    pills.forEach((p, i) => {
      expect(p.left).toBeGreaterThanOrEqual(-11)
      expect(p.left + p.width).toBeLessThanOrEqual(TRACK + 7)
      if (i) expect(p.left).toBeGreaterThan(pills[i - 1].left + pills[i - 1].width)
    })
    return pills
  }
  it('never overlaps, loses a reset or leaves the track', () => {
    const tools = ['claude', 'codex', 'cursor', 'antigravity'] as const
    let seed = 7
    const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let run = 0; run < 400; run++) {
      const events = Array.from({ length: Math.ceil(rand() * 18) }, () => at(rand() * 24, tools[Math.floor(rand() * 4)]))
      check(events.sort((a, b) => a.at - b.at))
    }
    check([at(0.001), at(23.999)])
    check([])
  })
  it('keeps a marker small however many tools share a time', () => {
    const ids = ['claude', 'codex', 'cursor', 'antigravity', 'grok', 'opencode', 'muse', 'pi', 'fx', 'devin', 'droid', 'copilot', 'gemini'] as const
    const [pill] = check(ids.map((id) => at(2, id)))
    expect(pill.width).toBe(check(ids.slice(0, 3).map((id) => at(2, id)))[0].width)
  })
  it('counts only clearly different times behind a marker', () => {
    expect(check([at(1), at(1.05, 'codex')])[0].more).toBe(0)
    expect(check([at(1), at(1.5)])[0].more).toBe(1)
  })
})

describe('days', () => {
  it('counts calendar days across any time of day', () => {
    expect(dayOf(new Date(2026, 11, 11, 0, 1).getTime(), NOW)).toBe(1)
    expect(dayOf(new Date(2026, 11, 10, 0, 0).getTime(), NOW)).toBe(0)
    for (let n = -400; n <= 400; n++) expect(dayOf(dateAt(n, NOW).getTime(), NOW)).toBe(n)
  })
  it('lays out every month with each day once, Monday first', () => {
    for (let m = 0; m < 48; m++) {
      const now = new Date(2026, m, 15, 12).getTime()
      const cells = monthCells(now)
      const days = cells.filter((c): c is number => c !== null)
      const d = new Date(now)
      expect(cells.length % 7).toBe(0)
      expect(days.length).toBe(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())
      expect(dateAt(days[0], now).getDate()).toBe(1)
      expect(cells.indexOf(days[0])).toBe((dateAt(days[0], now).getDay() + 6) % 7)
    }
  })
  it('puts every day of the year in the activity grid once, with twelve month names', () => {
    for (const year of [2026, 2027, 2028, 2029, 2033]) {
      for (const now of [new Date(year, 0, 1, 1).getTime(), new Date(year, 6, 2, 12).getTime(), new Date(year, 11, 31, 23).getTime()]) {
        const weeks = heatWeeks(now, true)
        const days = weeks.flatMap((w) => w.days).filter((n): n is number => n !== null)
        expect(days.length).toBe(Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY))
        expect(new Set(days).size).toBe(days.length)
        expect(weeks.filter((w) => w.label).length).toBe(12)
      }
    }
  })
  it('ends the 3-month grid with this week', () => {
    const weeks = heatWeeks(NOW, false)
    expect(weeks.length).toBe(13)
    expect(weeks[12].days).toContain(0)
    expect(weeks[12].label).not.toBe('')
  })
  it('sums spend for one tool or all', () => {
    expect(sumOf({ claude: 2, codex: 3 }, null)).toBe(5)
    expect(sumOf({ claude: 2 }, 'codex')).toBe(0)
    expect(sumOf(undefined, null)).toBe(0)
  })
})

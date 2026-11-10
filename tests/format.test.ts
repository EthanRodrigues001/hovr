import { describe, expect, it } from 'vitest'
import { compact, dayLabel, percent, span, splitLabel, usd, weekdayTime } from '../src/lib/format'

describe('compact', () => {
  it('formats each magnitude', () => {
    expect(compact(0)).toBe('0')
    expect(compact(999)).toBe('999')
    expect(compact(1000)).toBe('1.0K')
    expect(compact(12_345)).toBe('12K')
    expect(compact(1_500_000)).toBe('1.5M')
    expect(compact(2_345_000_000)).toBe('2.35B')
  })
  it('never rolls over into an unreadable "1000.0K"', () => {
    expect(compact(999_999)).not.toMatch(/^1000/)
    expect(compact(999_999_999)).not.toMatch(/^1000/)
    expect(compact(9_999)).not.toMatch(/^10\.0/)
  })
  it('survives junk numbers', () => {
    expect(compact(NaN)).toBe('0')
    expect(compact(-5)).toBe('-5')
    expect(compact(Infinity)).not.toContain('NaN')
  })
})

describe('usd', () => {
  it('handles null, undefined, small and large', () => {
    expect(usd(null)).toBe('–')
    expect(usd(undefined)).toBe('–')
    expect(usd(0)).toBe('$0.00')
    expect(usd(1.005)).toMatch(/^\$1\.0[01]$/)
    expect(usd(1234.5)).toContain('1,234.50')
  })
  it('does not print NaN', () => {
    expect(usd(NaN)).toBe('–')
  })
})

describe('percent', () => {
  it('formats shares', () => {
    expect(percent(0)).toBe('0.0%')
    expect(percent(0.5)).toBe('50.0%')
    expect(percent(1)).toBe('100.0%')
    expect(percent(0.0005)).toBe('<0.1%')
  })
  it('does not print NaN', () => {
    expect(percent(NaN)).toBe('–')
  })
})

describe('dayLabel', () => {
  it('uses the local date with no timezone shift', () => {
    expect(dayLabel('2026-10-30')).toMatch(/30/)
    expect(dayLabel('2026-01-01')).toMatch(/1/)
  })
  it('does not throw on garbage', () => {
    expect(() => dayLabel('garbage')).not.toThrow()
  })
})

describe('weekdayTime', () => {
  const now = new Date(2026, 9, 30, 12, 0).getTime()
  it('omits the date within five days and adds it beyond', () => {
    const near = weekdayTime(new Date(2026, 9, 31, 3, 24).getTime(), now)
    const far = weekdayTime(new Date(2026, 10, 20, 3, 24).getTime(), now)
    expect(near).toMatch(/03:24$/)
    expect(far.split(' ').length).toBeGreaterThan(near.split(' ').length)
  })
})

describe('weekdayTime junk', () => {
  it('never prints "Invalid Date"', () => {
    expect(weekdayTime(NaN)).toBe('–')
    expect(weekdayTime(Infinity)).toBe('–')
    expect(weekdayTime(8.64e15 + 1)).toBe('–')
  })
})

describe('span', () => {
  it('formats minutes, hours and days', () => {
    expect(span(0)).toBe('0m')
    expect(span(40 * 60_000)).toBe('40m')
    expect(span(8 * 3_600_000)).toBe('8h')
    expect(span(8.5 * 3_600_000)).toBe('8h 30m')
    expect(span((39 * 3600_000))).toBe('39h')
    expect(span(63 * 3_600_000)).toBe('2d 15h')
  })
  it('clamps negatives and junk to 0m', () => {
    expect(span(-1000)).toBe('0m')
    expect(span(NaN)).toBe('0m')
  })
  it('rounds 59.6 minutes to 1h, not "60m"', () => {
    expect(span(59.6 * 60_000)).toBe('1h')
  })
})

describe('splitLabel', () => {
  it('puts the distinguishing part last', () => {
    expect(splitLabel('Claude & GPT (shared) · 5-hour')).toEqual({ head: 'Claude & GPT (shared)', tail: '5-hour' })
    expect(splitLabel('A · B · Weekly')).toEqual({ head: 'A · B', tail: 'Weekly' })
  })
  it('leaves plain, empty and edge labels alone', () => {
    expect(splitLabel('Session')).toEqual({ head: '', tail: 'Session' })
    expect(splitLabel('')).toEqual({ head: '', tail: '' })
    expect(splitLabel(' · x')).toEqual({ head: '', tail: ' · x' })
    expect(splitLabel('x · ')).toEqual({ head: '', tail: 'x · ' })
  })
})

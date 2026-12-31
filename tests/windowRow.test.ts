import { describe, expect, it } from 'vitest'
import { rowPercents } from '../src/lib/windowRow'

describe('rowPercents', () => {
  it.each([NaN, Infinity, -Infinity])('treats %s as unused, never NaN', (v) => {
    const p = rowPercents(v)
    expect(Object.values(p).every((x) => (typeof x === 'number' ? Number.isFinite(x) : !x.includes('NaN')))).toBe(true)
    expect(p.exact).toBe(100)
    expect(p.used).toBe(0)
  })

  it('clamps negative and over-100 input', () => {
    expect(rowPercents(-20)).toMatchObject({ exact: 100, used: 0 })
    expect(rowPercents(250)).toMatchObject({ exact: 0, remaining: 0, used: 100, shown: '0' })
  })

  it('shows one decimal just under 100% and whole numbers elsewhere', () => {
    expect(rowPercents(3).shown).toBe('97')
    expect(rowPercents(97).shown).toBe('3')
    expect(rowPercents(0.4).shown).toBe('99.6')
  })
})

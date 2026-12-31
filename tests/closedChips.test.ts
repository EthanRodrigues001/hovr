import { describe, expect, it } from 'vitest'
import { pillChips, pinnedChips } from '../shared/closedChips'

const c = (id: string, remaining: number | null) => ({ id, remaining })

describe('pinnedChips', () => {
  const t = (id: string, remaining: number) => ({ status: { id }, remaining })
  const all = [t('a', 90), t('b', 10), t('c', 50)]
  it('shows the tightest tool until something is pinned', () => {
    expect(pinnedChips(all, 'mini', []).map((x) => x.status.id)).toEqual(['b'])
    expect(pinnedChips(all, 'edge', ['c', 'a']).map((x) => x.status.id)).toEqual(['a', 'c'])
    expect(pinnedChips(all, 'edge', ['gone']).map((x) => x.status.id)).toEqual(['b'])
    expect(pinnedChips(all, 'compact', ['a'])).toHaveLength(3)
  })
})

describe('pillChips', () => {
  it('shows the tightest tools first, so a critical 5th tool is not hidden', () => {
    const r = pillChips([c('a', 90), c('b', 80), c('c', 70), c('d', 60), c('e', 5), c('f', 95)], 4)
    expect(r.shown.map((x) => x.id)).toEqual(['e', 'd', 'c', 'b'])
    expect(r.extra).toBe(2)
    expect(r.hiddenCritical).toBe(false)
  })
  it('keeps provider order on ties', () => {
    expect(pillChips([c('a', 50), c('b', 50), c('c', 50)], 2).shown.map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('flags a critical tool that is still hidden', () => {
    const r = pillChips([c('a', 1), c('b', 2), c('c', 3), c('d', 4), c('e', 10), c('f', 11)], 4)
    expect(r.extra).toBe(2)
    expect(r.hiddenCritical).toBe(true)
  })
  it('leaves four or fewer tools unchanged in count, nothing hidden', () => {
    const r = pillChips([c('a', 40), c('b', null), c('c', 20)], 4)
    expect(r.shown.map((x) => x.id)).toEqual(['c', 'a', 'b'])
    expect(r.extra).toBe(0)
    expect(r.hiddenCritical).toBe(false)
  })
})

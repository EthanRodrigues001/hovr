import { describe, expect, it } from 'vitest'
import { tightestFirst } from '../shared/usageMath'

describe('tightestFirst', () => {
  it('puts the least remaining first and unknown readings last', () => {
    const out = tightestFirst([{ remaining: null }, { remaining: 80 }, { remaining: 0 }, { remaining: 40 }])
    expect(out.map((x) => x.remaining)).toEqual([0, 40, 80, null])
  })
})

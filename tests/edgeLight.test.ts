import { describe, expect, it } from 'vitest'
import { blendAt } from '../src/components/edgeLight'

describe('blendAt', () => {
  const xs = [40, 100, 160]
  it('holds the end colours past the outer tools', () => {
    expect(blendAt(0, xs)).toEqual({ i: 0, j: 0, k: 0 })
    expect(blendAt(200, xs)).toEqual({ i: 2, j: 2, k: 0 })
  })
  it('blends between neighbours', () => {
    expect(blendAt(70, xs)).toEqual({ i: 0, j: 1, k: 0.5 })
    expect(blendAt(130, xs)).toEqual({ i: 1, j: 2, k: 0.5 })
    expect(blendAt(160, xs)).toEqual({ i: 2, j: 2, k: 0 })
  })
  it('works with a single tool', () => {
    expect(blendAt(90, [55])).toEqual({ i: 0, j: 0, k: 0 })
  })
})

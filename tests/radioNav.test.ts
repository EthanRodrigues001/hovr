import { describe, expect, it } from 'vitest'
import { nextRadioIndex } from '../src/lib/radioNav'

describe('nextRadioIndex', () => {
  it('moves and wraps with arrows', () => {
    expect(nextRadioIndex(0, 'ArrowRight', 3)).toBe(1)
    expect(nextRadioIndex(2, 'ArrowDown', 3)).toBe(0)
    expect(nextRadioIndex(0, 'ArrowLeft', 3)).toBe(2)
    expect(nextRadioIndex(1, 'ArrowUp', 3)).toBe(0)
  })
  it('Home and End jump to the ends', () => {
    expect(nextRadioIndex(1, 'Home', 4)).toBe(0)
    expect(nextRadioIndex(1, 'End', 4)).toBe(3)
  })
  it('skips disabled radios, including the ends', () => {
    expect(nextRadioIndex(0, 'ArrowRight', 4, (i) => i === 1)).toBe(2)
    expect(nextRadioIndex(1, 'Home', 4, (i) => i === 0)).toBe(1)
    expect(nextRadioIndex(1, 'End', 4, (i) => i === 3)).toBe(2)
    expect(nextRadioIndex(0, 'ArrowRight', 2, () => true)).toBeNull()
  })
  it('ignores other keys and empty groups', () => {
    expect(nextRadioIndex(0, 'a', 3)).toBeNull()
    expect(nextRadioIndex(0, 'ArrowRight', 0)).toBeNull()
  })
})

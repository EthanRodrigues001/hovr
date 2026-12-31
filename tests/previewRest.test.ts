import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REST_AFTER_MS, restTimer } from '../src/components/settings/previewRest'

describe('restTimer', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('rests after the quiet spell, wakes on a poke and rests again', () => {
    const seen = vi.fn()
    const timer = restTimer(seen)
    vi.advanceTimersByTime(REST_AFTER_MS - 1)
    expect(seen).not.toHaveBeenCalledWith(true)
    timer.poke() // input just before the deadline restarts it
    vi.advanceTimersByTime(REST_AFTER_MS - 1)
    expect(seen).not.toHaveBeenCalledWith(true)
    vi.advanceTimersByTime(1)
    expect(seen).toHaveBeenLastCalledWith(true)
    timer.poke()
    expect(seen).toHaveBeenLastCalledWith(false)
    vi.advanceTimersByTime(REST_AFTER_MS)
    expect(seen).toHaveBeenLastCalledWith(true)
  })

  it('leaves no timer behind once stopped', () => {
    restTimer(vi.fn()).stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})

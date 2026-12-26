import { describe, expect, it, vi } from 'vitest'
import { createHistoryLoader } from '../src/lib/historyCache'

describe('history loader', () => {
  it('shares one scan between callers of the same range, and rescans afterwards', async () => {
    const fetch = vi.fn(async (days: number) => ({ days }))
    const load = createHistoryLoader(fetch)
    const [a, b] = await Promise.all([load('90:true', 90), load('90:true', 90)])
    expect(a).toBe(b)
    expect(fetch).toHaveBeenCalledTimes(1)
    await load('90:true', 90)
    expect(fetch).toHaveBeenCalledTimes(2)
    await load('30:true', 30)
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})

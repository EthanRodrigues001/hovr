import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const dirs = vi.hoisted(() => ({ home: '' }))
vi.mock('electron', () => ({ app: { getPath: () => dirs.home, getAppPath: () => dirs.home } }))
vi.mock('node:os', async (original) => ({ ...(await original<typeof import('node:os')>()), homedir: () => dirs.home }))
vi.mock('../electron/main/history/cursorEvents', () => ({ readCursorHistory: async () => [] }))

const rates = (input: number) => ({ 'model-1': { input_cost_per_token: input, output_cost_per_token: 0 } })
const HOUR = 3_600_000
const prices = () => join(dirs.home, 'prices.json')
const save = (ageHours: number) =>
  writeFileSync(prices(), JSON.stringify({ fetchedAt: new Date(Date.now() - ageHours * HOUR).toISOString(), doc: rates(1) }))
const savedAt = (): string => JSON.parse(readFileSync(prices(), 'utf8')).fetchedAt
const ok = () => new Response(JSON.stringify(rates(2)))
const offline = () => Promise.reject(new Error('offline'))

/** A fresh module per test (prices are memoised) reading one 100-token record. */
async function report(): Promise<() => Promise<{ cost: number; asOf: string | null }>> {
  const { getHistory } = await import('../electron/main/history/historyService')
  return async () => {
    const r = await getHistory(30, { CLAUDE_CONFIG_DIR: dirs.home })
    return { cost: r.totals.costUsd ?? 0, asOf: r.pricesAsOf }
  }
}

beforeEach(() => {
  vi.resetModules()
  dirs.home = mkdtempSync(join(tmpdir(), 'hovr-prices-'))
  const project = join(dirs.home, 'projects', 'p')
  mkdirSync(project, { recursive: true })
  const message = { id: 'm', model: 'model-1', usage: { input_tokens: 100, output_tokens: 0 } }
  writeFileSync(join(project, 's.jsonl'), JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), requestId: 'r', message }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  rmSync(dirs.home, { recursive: true, force: true, maxRetries: 5 })
})

// The first test also loads the service, which takes seconds on a busy machine.
describe('price table refresh', { timeout: 30_000 }, () => {
  it('answers from a stale table while the download stalls, then uses the new one', async () => {
    save(30)
    const old = savedAt()
    let finish!: (r: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((r) => (finish = r)))
    vi.stubGlobal('fetch', fetch)
    const get = await report()
    expect(await get()).toEqual({ cost: 100, asOf: old })
    expect(await get()).toEqual({ cost: 100, asOf: old })
    expect(fetch).toHaveBeenCalledTimes(1)
    finish(ok())
    await vi.waitFor(() => expect(savedAt()).not.toBe(old), 10_000)
    expect(await get()).toEqual({ cost: 200, asOf: savedAt() })
  })

  it('waits for the download on a first run, one fetch for parallel reports', async () => {
    const fetch = vi.fn(async () => ok())
    vi.stubGlobal('fetch', fetch)
    const { getHistory } = await import('../electron/main/history/historyService')
    const env = { CLAUDE_CONFIG_DIR: dirs.home }
    // Different windows, so the reports are not merged before they reach the prices.
    const both = await Promise.all([getHistory(7, env), getHistory(30, env)])
    expect(both.map((r) => r.totals.costUsd)).toEqual([200, 200])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('reports without costs when there is no table and no network', async () => {
    vi.stubGlobal('fetch', offline)
    expect(await (await report())()).toEqual({ cost: 0, asOf: null })
  })

  it('does not retry a failed download for 10 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    save(30)
    const fetch = vi.fn(offline)
    vi.stubGlobal('fetch', fetch)
    const get = await report()
    await get()
    vi.setSystemTime(Date.now() + 9 * 60_000)
    await get()
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.setSystemTime(Date.now() + 2 * 60_000)
    await get()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('does not fetch while the table is fresh', async () => {
    save(1)
    const fetch = vi.fn(offline)
    vi.stubGlobal('fetch', fetch)
    expect((await (await report())()).cost).toBe(100)
    expect(fetch).not.toHaveBeenCalled()
  })
})

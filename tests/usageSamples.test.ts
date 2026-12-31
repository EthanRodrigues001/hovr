import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UsageState } from '../shared/usage'

let dir = ''
vi.mock('../electron/store/paths', () => ({ PATHS: { root: () => dir } }))
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  return { ...real, readFile: vi.fn(real.readFile) }
})

const state = (used: number, provider = 'claude', id = '5h'): UsageState =>
  ({ usage: { [provider]: { windows: [{ id, usedPercent: used }] } }, providers: [] }) as unknown as UsageState

async function fresh() {
  vi.resetModules()
  return import('../electron/main/usageSamples')
}
const file = () => join(dir, 'usage-samples.jsonl')
const DAY = 86_400_000

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hovr-samples-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('usage samples', () => {
  it('records then reads back sorted and filtered by since', async () => {
    const m = await fresh()
    await m.recordSamples(state(10), 1_000_000)
    await m.recordSamples(state(20), 1_000_000 + 10 * 60_000)
    const all = await m.readSamples('claude', '5h', 0)
    expect(all.map((s) => s.used)).toEqual([10, 20])
    expect(await m.readSamples('claude', '5h', 1_000_000 + 60_000)).toHaveLength(1)
    expect(await m.readSamples('codex', '5h', 0)).toEqual([])
  })

  it('skips an unchanged reading within the minimum gap, but keeps a changed one', async () => {
    const m = await fresh()
    await m.recordSamples(state(10), 1_000_000)
    await m.recordSamples(state(10), 1_000_000 + 60_000)
    await m.recordSamples(state(11), 1_000_000 + 120_000)
    expect(await m.readSamples('claude', '5h', 0)).toHaveLength(2)
  })

  it('rounds to two decimals', async () => {
    const m = await fresh()
    await m.recordSamples(state(12.34567), 5)
    expect((await m.readSamples('claude', '5h', 0))[0].used).toBe(12.35)
  })

  it('reads a missing file as empty and does not create one when nothing to record', async () => {
    const m = await fresh()
    expect(await m.readSamples('claude', '5h', 0)).toEqual([])
    await m.recordSamples({ usage: {}, providers: [] } as unknown as UsageState)
    expect(existsSync(file())).toBe(false)
  })

  it('skips torn and malformed lines instead of failing', async () => {
    const now = Date.now()
    writeFileSync(
      file(),
      [
        JSON.stringify({ k: 'claude:5h', t: now - 1000, used: 5 }),
        '{"k":"claude:5h","t":',
        'not json',
        JSON.stringify({ k: 'claude:5h', t: 'x', used: 1 }),
        JSON.stringify({ k: 7, t: now, used: 1 }),
        JSON.stringify({ k: 'claude:5h', t: now, used: 6 })
      ].join('\n') + '\n'
    )
    const m = await fresh()
    expect((await m.readSamples('claude', '5h', 0)).map((s) => s.used)).toEqual([5, 6])
  })

  it('drops entries older than 40 days on first load', async () => {
    const now = Date.now()
    writeFileSync(
      file(),
      [
        JSON.stringify({ k: 'claude:5h', t: now - 41 * DAY, used: 1 }),
        JSON.stringify({ k: 'claude:5h', t: now - DAY, used: 2 })
      ].join('\n') + '\n'
    )
    const m = await fresh()
    await m.recordSamples(state(50), now)
    const onDisk = readFileSync(file(), 'utf8')
    expect(onDisk).not.toContain('"used":1,')
    expect((await m.readSamples('claude', '5h', 0)).map((s) => s.used)).toEqual([2, 50])
  })

  it('never throws when the directory cannot be written', async () => {
    dir = join(dir, 'a-file')
    writeFileSync(dir, 'x')
    const m = await fresh()
    await expect(m.recordSamples(state(1))).resolves.toBeUndefined()
  })

  it('handles a provider with no limits and a window with NaN', async () => {
    const m = await fresh()
    await m.recordSamples({ usage: { claude: undefined }, providers: [] } as unknown as UsageState)
    await expect(m.recordSamples(state(NaN))).resolves.toBeUndefined()
    const got = await m.readSamples('claude', '5h', 0)
    for (const s of got) expect(Number.isFinite(s.used)).toBe(true)
  })

  it('shows a sample recorded after an earlier read', async () => {
    const m = await fresh()
    await m.recordSamples(state(10), 1_000_000)
    expect(await m.readSamples('claude', '5h', 0)).toHaveLength(1)
    await m.recordSamples(state(20), 1_000_000 + 10 * 60_000)
    expect(await m.readSamples('claude', '5h', 0)).toHaveLength(2)
  })

  it('reads the file once for many parallel calls, and gives each its own copy', async () => {
    const m = await fresh()
    await m.recordSamples(state(10), 1_000_000)
    const { readFile } = await import('node:fs/promises')
    vi.mocked(readFile).mockClear()
    const [a, b] = await Promise.all(Array.from({ length: 8 }, () => m.readSamples('claude', '5h', 0)))
    expect(readFile).toHaveBeenCalledTimes(1)
    a[0].used = 99
    expect(b[0].used).toBe(10)
  })

  it('does not join a read that began before an append', async () => {
    const m = await fresh()
    await m.recordSamples(state(10), 1_000_000)
    const { readFile } = await import('node:fs/promises')
    let release = (_raw: string): void => {}
    vi.mocked(readFile).mockImplementationOnce(() => new Promise<string>((r) => (release = r)))
    const early = m.readSamples('claude', '5h', 0)
    await m.recordSamples(state(20), 1_000_000 + 10 * 60_000)
    expect(await m.readSamples('claude', '5h', 0)).toHaveLength(2)
    release('')
    expect(await early).toEqual([])
  })

  it('does not remember a failed read: missing file, then created', async () => {
    const m = await fresh()
    expect(await m.readSamples('claude', '5h', 0)).toEqual([])
    writeFileSync(file(), JSON.stringify({ k: 'claude:5h', t: 1, used: 3 }) + '\n')
    expect(await m.readSamples('claude', '5h', 0)).toEqual([{ t: 1, used: 3 }])
  })
})

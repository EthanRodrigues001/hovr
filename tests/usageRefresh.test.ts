import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderStatus, UsageState } from '../shared/usage'

type Gate = { promise: Promise<void>; open: () => void }
const gate = (): Gate => {
  let open = (): void => {}
  const promise = new Promise<void>((r) => (open = r))
  return { promise, open }
}

const h = vi.hoisted(() => ({
  settings: { disabledProviders: [] as string[], usageRefreshMinutes: 5, accounts: [] as { id: string; provider: string; label: string }[] },
  pushes: [] as UsageState[],
  log: [] as string[],
  drivers: [] as unknown[],
  accountDrivers: {} as Record<string, unknown>,
  samples: [] as UsageState[],
  alerts: [] as UsageState[]
}))

vi.mock('electron', () => ({ app: { getPath: () => 'userData' }, safeStorage: {} }))
vi.mock('../electron/store/settings', () => ({ loadSettings: () => h.settings }))
vi.mock('../electron/main/state', () => ({
  loadSettings: () => h.settings,
  saveSettings: () => {},
  pushState: { usage: (s: UsageState) => h.pushes.push(structuredClone(s)) }
}))
vi.mock('../electron/main/config', () => ({ runtime: {} }))
vi.mock('../electron/main/alerts', () => ({ checkAlerts: (s: UsageState) => h.alerts.push(s) }))
vi.mock('../electron/main/usageSamples', () => ({ recordSamples: async (s: UsageState) => void h.samples.push(s) }))
vi.mock('../electron/main/providers/install', () => ({ canInstall: async () => false }))
vi.mock('../electron/main/providers/registry', () => ({ DRIVERS: h.drivers }))
vi.mock('../electron/main/providers/claude', () => ({ claudeDriver: (h.accountDrivers.claude = {}) }))
vi.mock('../electron/main/providers/codex', () => ({ codexDriver: (h.accountDrivers.codex = {}), findCodex: async () => undefined }))
vi.mock('../electron/main/providers/cursor', () => ({ cursorDriver: (h.accountDrivers.cursor = {}) }))
vi.mock('../electron/main/providers/grok', () => ({ grokDriver: (h.accountDrivers.grok = {}), findGrok: async () => undefined }))
vi.mock('../electron/main/providers/opencode', () => ({ opencodeDriver: (h.accountDrivers.opencode = {}) }))
vi.mock('../electron/main/providers/claudeCli', () => ({ findClaude: async () => undefined }))
vi.mock('../electron/main/providers/cli', () => ({ findCli: async () => undefined, killCli: () => {}, spawnCli: () => {} }))

let pct = 0
let installed: Record<string, boolean> = {}
let hold: Record<string, Gate | undefined> = {}
let fail: Record<string, boolean> = {}

const limits = () => ({ windows: [{ id: '5h', usedPercent: pct }], checkedAt: `t${pct}`, plan: `p${pct}` })
const read = async (key: string) => {
  h.log.push(`read ${key}`)
  await hold[key]?.promise
  h.log.push(`done ${key}`)
  return fail[key] ? { windows: [], checkedAt: 'x', unavailable: { reason: 'probeFailed', message: `boom${pct}` } } : limits()
}

async function service(ids: string[], accounts: string[] = []) {
  vi.resetModules()
  h.settings.accounts = accounts.map((p) => ({ id: `${p}-x`, provider: p, label: p }))
  h.drivers.length = 0
  h.drivers.push(
    ...ids.map((id) => ({
      id,
      label: id,
      supportsLimits: true,
      detect: async () => ({ installed: installed[id] ?? true, authState: 'authenticated' }),
      read: () => read(id)
    }))
  )
  const m = await import('../electron/main/usageService')
  for (const [p, d] of Object.entries(h.accountDrivers)) Object.assign(d as object, { detect: async () => ({ authState: 'authenticated' }), read: () => read(`${p} account`) })
  return m
}

const tick = () => new Promise((r) => setTimeout(r, 5))
const used = (s: UsageState, id: string) => s.usage[id as 'codex']?.windows[0]?.usedPercent
const acct = (s: UsageState, p: string) => s.accounts?.find((a) => a.provider === p)?.windows[0]?.usedPercent
const ids = (s: UsageState) => s.providers.map((p) => p.id)
/** A tool's numbers and its status must always come from the same read. */
const expectPaired = () => {
  for (const s of h.pushes)
    for (const p of s.providers as ProviderStatus[]) {
      const l = s.usage[p.id]
      expect([p.checkedAt, p.plan]).toEqual([l?.checkedAt, l?.plan])
    }
}
const start = 1_000_000
let now = start

beforeEach(() => {
  now = start
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  pct = 10
  installed = {}
  hold = {}
  fail = {}
  h.settings.disabledProviders = []
  h.pushes.length = h.log.length = h.samples.length = h.alerts.length = 0
})

describe('publishing each tool as it finishes', () => {
  it('pushes healthy tools and their accounts while another hangs, in a stable order', async () => {
    const m = await service(['claude', 'codex', 'grok'], ['claude', 'codex'])
    await m.refreshUsage()
    pct = 20
    now += 400_000
    h.pushes.length = h.log.length = h.samples.length = h.alerts.length = 0
    hold.claude = gate()
    hold.grok = gate()
    const run = m.refreshUsage()
    await tick()
    let last = h.pushes.at(-1)!
    expect([used(last, 'codex'), acct(last, 'codex'), used(last, 'claude'), used(last, 'grok')]).toEqual([20, 20, 10, 10])
    // The hung vendor's account waits for its own main read only.
    expect(h.log).not.toContain('read claude account')
    expect(h.samples).toHaveLength(0)
    hold.grok.open() // finishes before claude, which is listed first
    await tick()
    hold.claude.open()
    await run
    last = h.pushes.at(-1)!
    for (const s of h.pushes) expect(ids(s)).toEqual(['claude', 'codex', 'grok'])
    expect([used(last, 'claude'), acct(last, 'claude')]).toEqual([20, 20])
    expect(h.log.indexOf('done claude')).toBeLessThan(h.log.indexOf('read claude account'))
    expect(h.log.filter((l) => l.startsWith('read')).sort()).toEqual(['read claude', 'read claude account', 'read codex', 'read codex account', 'read grok'])
    expect(h.samples).toEqual([last])
    expect(h.alerts).toEqual([last])
    expectPaired()
  })

  it('shows only working tools early on the first run', async () => {
    installed.cursor = false
    h.settings.disabledProviders = ['grok']
    const m = await service(['claude', 'cursor', 'grok', 'codex'])
    hold.claude = gate()
    const run = m.refreshUsage()
    await tick()
    expect(h.pushes.map(ids)).toEqual([['codex']])
    hold.claude.open()
    await run
    expect(ids(h.pushes.at(-1)!)).toEqual(['claude', 'cursor', 'grok', 'codex'])
    expect(h.pushes).toHaveLength(3)
  })

  it('does not push an unchanged state again', async () => {
    const m = await service(['claude', 'codex'], ['codex'])
    await m.refreshUsage()
    h.pushes.length = 0
    await m.refreshUsage()
    expect(h.pushes).toHaveLength(0)
  })

  it('keeps a failure message and its stale flag together with the old numbers', async () => {
    const m = await service(['claude', 'codex'])
    await m.refreshUsage()
    h.pushes.length = 0
    now += 400_000
    pct = 20
    fail.codex = true
    hold.claude = gate()
    const run = m.refreshUsage()
    await tick()
    expect(h.pushes.at(-1)!.providers[1]).toMatchObject({ lastError: 'boom20', stale: true, checkedAt: 't10' })
    hold.claude.open()
    await run
    expectPaired()
  })

  it('ends a tool switched off mid-run as off, without a second read', async () => {
    const m = await service(['claude', 'codex'])
    await m.refreshUsage()
    now += 400_000
    h.log.length = 0
    hold.claude = gate()
    const run = m.refreshUsage()
    await tick()
    h.settings.disabledProviders = ['codex']
    void m.refreshUsage(true) // queues the follow-up; must not make the running one manual
    hold.claude.open()
    await run
    await tick()
    const last = h.pushes.at(-1)!
    expect(last.providers[1].enabled).toBe(false)
    expect(last.usage.codex).toBeUndefined()
    expect(h.log.filter((l) => l === 'read codex')).toHaveLength(1)
    expectPaired()
  })

  it('still reads accounts of a disabled, uninstalled or driverless tool', async () => {
    installed.codex = false
    h.settings.disabledProviders = ['claude']
    const m = await service(['claude', 'codex'], ['claude', 'codex', 'grok'])
    await m.refreshUsage()
    const last = h.pushes.at(-1)!
    expect(['claude', 'codex', 'grok'].map((p) => acct(last, p))).toEqual([10, 10, 10])
    expect(h.log.filter((l) => l.startsWith('read')).sort()).toEqual(['read claude account', 'read codex account', 'read grok account'])
  })
})

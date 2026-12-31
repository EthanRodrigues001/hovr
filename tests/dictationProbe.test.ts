import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ spawns: 0, reply: [] as Array<(kind: 'gpu' | 'cpu' | 'fail') => void>, download: [] as unknown[][] }))

vi.mock('electron', () => ({ app: { isPackaged: true }, dialog: {}, globalShortcut: {}, ipcMain: {}, net: {} }))
vi.mock('../electron/main/tray', () => ({}))
vi.mock('../electron/main/state', () => ({ pushState: {} }))
vi.mock('../electron/main/dictation/pillWindow', () => ({}))
vi.mock('../electron/main/dictation/winclip', () => ({}))
vi.mock('../electron/main/dictation/keys', () => ({}))
vi.mock('../electron/store/settings', () => ({ loadSettings: () => ({ dictation: { idleUnloadMinutes: 5, modelId: 'x' } }) }))
vi.mock('../electron/main/models/store', () => ({
  defaultModelsDir: () => '',
  listImported: async () => [],
  ModelManager: class {
    list = async () => []
    download = async (...a: unknown[]) => void h.download.push(a)
  }
}))
vi.mock('../electron/main/engine/spawn', () => ({
  spawnEngineWorker: () => {
    h.spawns++
    let msg: (m: unknown) => void = () => {}
    return {
      post: () =>
        void h.reply.push((kind) =>
          msg(kind === 'fail' ? { id: 0, ok: false, error: { name: 'Error', message: 'no' } } : { id: 0, ok: true, result: [{ id: 'd', name: 'd', kind }] })
        ),
      kill: () => {},
      onMessage: (cb: (m: unknown) => void) => (msg = cb),
      onExit: () => {}
    }
  }
}))

const load = () => import('../electron/main/dictation/service')
const MODEL = 'parakeet-unified-en-0.6b'
const quant = async (s: Awaited<ReturnType<typeof load>>) => (await s.listModels()).find((r) => r.id === MODEL)?.recommendedQuant
const tick = () => new Promise((r) => setImmediate(r))

beforeEach(() => {
  vi.resetModules()
  vi.useRealTimers()
  h.spawns = 0
  h.reply = []
  h.download = []
})

describe('dictation device probe', () => {
  it('starts one process for concurrent callers and lists before it answers', async () => {
    const s = await load()
    const devices = Promise.all([s.listDevices(), s.listDevices()])
    expect(await Promise.all([quant(s), quant(s)])).toEqual(['Q8_0', 'Q8_0'])
    expect(h.spawns).toBe(1)
    h.reply[0]('gpu')
    expect((await devices)[0]).toHaveLength(2)
    expect(await quant(s)).toBe('Q8_0')
    expect(h.spawns).toBe(1)
  })

  it.each([
    ['gpu', 'Q8_0'],
    ['cpu', 'Q4_K_M'],
    ['fail', 'Q4_K_M']
  ] as const)('a download chosen during the probe waits for it: %s gets %s', async (kind, want) => {
    const s = await load()
    await s.listModels()
    const done = s.downloadModel(MODEL)
    await tick()
    expect(h.download).toEqual([])
    h.reply[0](kind)
    await done
    expect(h.download).toEqual([[MODEL, want]])
    expect(await quant(s)).toBe(want)
  })

  it('does not repeat a failed probe for a minute, then tries again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const s = await load()
    const first = s.listDevices()
    h.reply[0]('fail')
    await expect(first).rejects.toThrow('no')
    await expect(s.listDevices()).rejects.toThrow('no')
    expect(await quant(s)).toBe('Q4_K_M')
    expect(h.spawns).toBe(1)
    vi.advanceTimersByTime(60_000)
    expect(await quant(s)).toBe('Q4_K_M')
    expect(h.spawns).toBe(2)
  })
})

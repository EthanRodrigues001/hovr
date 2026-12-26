import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EngineError, EngineSupervisor, type EngineEvent, type WorkerHandle } from '../electron/main/engine/supervisor'
import type { LoadSpec, ToMain, ToWorker } from '../shared/dictation/engineProtocol'

type Behavior = (msg: ToWorker, w: FakeWorker) => void

class FakeWorker implements WorkerHandle {
  posts: ToWorker[] = []
  killed = false
  private msgCb: (m: ToMain) => void = () => {}
  private exitCb: (c: number | null) => void = () => {}
  constructor(private behavior: Behavior) {}
  post(msg: ToWorker): void {
    this.posts.push(msg)
    this.behavior(msg, this)
  }
  kill(): void {
    this.killed = true
  }
  onMessage(cb: (m: ToMain) => void): void {
    this.msgCb = cb
  }
  onExit(cb: (c: number | null) => void): void {
    this.exitCb = cb
  }
  reply(m: ToMain): void {
    this.msgCb(m)
  }
  crash(code = 1): void {
    this.exitCb(code)
  }
}

const gpuInfo = { backend: 'Vulkan0', device: 'GPU', streaming: true, loadMs: 100 }
const cpuInfo = { backend: 'CPU', device: 'CPU', streaming: true, loadMs: 50 }

/** Default behavior: answer everything successfully, on the backend that was asked for. */
const happy: Behavior = (msg, w) => {
  if (!('id' in msg)) return
  switch (msg.type) {
    case 'load':
      return w.reply({ id: msg.id, ok: true, result: msg.spec.backend === 'cpu' ? cpuInfo : gpuInfo })
    case 'transcribe':
      return w.reply({ id: msg.id, ok: true, result: 'hello world' })
    case 'streamBegin':
      return w.reply({ id: msg.id, ok: true })
    case 'streamEnd':
      return w.reply({ id: msg.id, ok: true, result: 'final text' })
  }
}

const spec: LoadSpec = { modelPath: 'm.gguf', backend: 'auto' }
const pcm = new Float32Array(1600)

function setup(behaviors: Behavior[] = [], opts: { idleMs?: number; forceCpu?: boolean } = {}) {
  const workers: FakeWorker[] = []
  const events: EngineEvent[] = []
  const forceChanges: boolean[] = []
  const sup = new EngineSupervisor({
    spawn: () => {
      const w = new FakeWorker(behaviors[workers.length] ?? happy)
      workers.push(w)
      return w
    },
    idleMs: opts.idleMs ?? 1000,
    forceCpu: opts.forceCpu,
    onForceCpuChange: (v) => forceChanges.push(v)
  })
  sup.onEvent((e) => events.push(e))
  sup.configure(spec)
  return { sup, workers, events, forceChanges }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('EngineSupervisor lifecycle', () => {
  it('starts lazily, loads once, and reuses the worker', async () => {
    const { sup, workers } = setup()
    expect(workers).toHaveLength(0)
    const a = await sup.ensureReady()
    const b = await sup.ensureReady()
    expect(a).toEqual(gpuInfo)
    expect(b).toEqual(gpuInfo)
    expect(workers).toHaveLength(1)
    expect(workers[0].posts.filter((p) => p.type === 'load')).toHaveLength(1)
  })

  it('concurrent ensureReady calls share one load', async () => {
    const { sup, workers } = setup()
    await Promise.all([sup.ensureReady(), sup.ensureReady(), sup.ensureReady()])
    expect(workers).toHaveLength(1)
    expect(workers[0].posts.filter((p) => p.type === 'load')).toHaveLength(1)
  })

  it('fails clearly when no model is selected', async () => {
    const sup = new EngineSupervisor({ spawn: () => new FakeWorker(happy) })
    await expect(sup.ensureReady()).rejects.toMatchObject({ kind: 'no-model' })
  })

  it('exits the worker after the idle time and reloads on next use', async () => {
    const { sup, workers, events } = setup([], { idleMs: 1000 })
    await sup.transcribe(pcm)
    expect(sup.running).toBe(true)
    vi.advanceTimersByTime(1001)
    expect(sup.running).toBe(false)
    expect(workers[0].killed).toBe(true)
    expect(events).toContainEqual({ type: 'idle-exit' })
    await sup.transcribe(pcm)
    expect(workers).toHaveLength(2)
    expect(sup.running).toBe(true)
  })

  it('does not idle-exit while a stream is active', async () => {
    const { sup, workers } = setup([], { idleMs: 1000 })
    await sup.beginStream(1)
    vi.advanceTimersByTime(10_000)
    expect(workers[0].killed).toBe(false)
    await sup.endStream(1)
    vi.advanceTimersByTime(1001)
    expect(workers[0].killed).toBe(true)
  })

  it('changing the model stops the old worker', async () => {
    const { sup, workers } = setup()
    await sup.ensureReady()
    sup.configure({ modelPath: 'other.gguf', backend: 'auto' })
    expect(workers[0].killed).toBe(true)
    expect(sup.running).toBe(false)
  })

  it('transcribe returns the text', async () => {
    const { sup } = setup()
    expect(await sup.transcribe(pcm)).toBe('hello world')
  })
})

describe('EngineSupervisor streaming', () => {
  it('delivers live text for the active session only', async () => {
    const { sup, workers } = setup()
    const seen: string[] = []
    sup.onText((s, full) => seen.push(`${s}:${full}`))
    await sup.beginStream(7)
    workers[0].reply({ type: 'text', session: 7, full: 'hello' })
    workers[0].reply({ type: 'text', session: 3, full: 'stale' })
    expect(seen).toEqual(['7:hello'])
  })

  it('forwards feeds for the active session and drops the rest', async () => {
    const { sup, workers } = setup()
    await sup.beginStream(1)
    sup.feed(1, pcm)
    sup.feed(2, pcm) // wrong session
    expect(workers[0].posts.filter((p) => p.type === 'feed')).toHaveLength(1)
    await sup.endStream(1)
    sup.feed(1, pcm) // after the end: feeding a finalized stream would throw in the engine
    expect(workers[0].posts.filter((p) => p.type === 'feed')).toHaveLength(1)
  })

  it('endStream returns the final text; ending a wrong session is refused', async () => {
    const { sup } = setup()
    await sup.beginStream(1)
    await expect(sup.endStream(9)).rejects.toBeInstanceOf(EngineError)
    expect(await sup.endStream(1)).toBe('final text')
  })

  it('cancelStream tells the worker and stops feeding', async () => {
    const { sup, workers } = setup()
    await sup.beginStream(1)
    sup.cancelStream(1)
    sup.feed(1, pcm)
    expect(workers[0].posts.some((p) => p.type === 'streamCancel')).toBe(true)
    expect(workers[0].posts.filter((p) => p.type === 'feed')).toHaveLength(0)
  })
})

describe('EngineSupervisor failures', () => {
  it('a crash during a request rejects it, forces CPU, and the next start uses CPU', async () => {
    const crashOnTranscribe: Behavior = (msg, w) => {
      if (msg.type === 'transcribe') return w.crash(1)
      happy(msg, w)
    }
    const { sup, workers, events, forceChanges } = setup([crashOnTranscribe])
    await expect(sup.transcribe(pcm)).rejects.toMatchObject({ kind: 'crashed' })
    expect(forceChanges).toEqual([true])
    expect(sup.isForcedCpu).toBe(true)
    expect(events.some((e) => e.type === 'crashed' && e.forcedCpu)).toBe(true)
    const info = await sup.ensureReady()
    expect(info.backend).toBe('CPU')
    expect(workers).toHaveLength(2)
    const load = workers[1].posts.find((p) => p.type === 'load') as Extract<ToWorker, { type: 'load' }>
    expect(load.spec.backend).toBe('cpu')
  })

  it('a crash mid-stream ends the session and the next stream works', async () => {
    const noEnd: Behavior = (msg, w) => {
      if (msg.type === 'streamEnd') return // never answers
      happy(msg, w)
    }
    const { sup, workers } = setup([noEnd])
    await sup.beginStream(1)
    const end = sup.endStream(1)
    workers[0].crash(1)
    await expect(end).rejects.toMatchObject({ kind: 'crashed' })
    sup.feed(1, pcm) // dropped, no worker
    await sup.beginStream(2)
    expect(workers).toHaveLength(2)
  })

  it('a hung request is killed at its deadline', async () => {
    const hang: Behavior = (msg, w) => {
      if (msg.type === 'transcribe') return // never answers
      happy(msg, w)
    }
    const { sup, workers } = setup([hang])
    await sup.ensureReady()
    const p = sup.transcribe(pcm)
    const assertion = expect(p).rejects.toMatchObject({ kind: 'timeout' })
    await vi.advanceTimersByTimeAsync(61_000) // GPU run floor is 60 s
    await assertion
    expect(workers[0].killed).toBe(true)
    expect(sup.isForcedCpu).toBe(true)
  })

  it('a GPU BackendError on load falls back to CPU once, with an event', async () => {
    const failGpu: Behavior = (msg, w) => {
      if (msg.type === 'load' && msg.spec.backend !== 'cpu') {
        return w.reply({ id: msg.id, ok: false, error: { name: 'BackendError', message: 'backend error (status 8)' } })
      }
      happy(msg, w)
    }
    const { sup, events, forceChanges } = setup([failGpu, happy])
    const info = await sup.ensureReady()
    expect(info.backend).toBe('CPU')
    expect(events.some((e) => e.type === 'fallback-cpu')).toBe(true)
    expect(forceChanges).toEqual([true])
  })

  it('a missing model file is not retried on CPU', async () => {
    const missing: Behavior = (msg, w) => {
      if (msg.type === 'load') {
        return w.reply({ id: msg.id, ok: false, error: { name: 'ModelFileNotFound', message: 'file not found' } })
      }
    }
    const { sup, workers, forceChanges } = setup([missing])
    await expect(sup.ensureReady()).rejects.toMatchObject({ kind: 'engine', detail: { name: 'ModelFileNotFound' } })
    expect(workers).toHaveLength(1)
    expect(forceChanges).toEqual([])
  })

  it('the persisted force-CPU marker starts the engine on CPU', async () => {
    const { sup, workers } = setup([], { forceCpu: true })
    await sup.ensureReady()
    const load = workers[0].posts.find((p) => p.type === 'load') as Extract<ToWorker, { type: 'load' }>
    expect(load.spec.backend).toBe('cpu')
  })

  it('shutdown rejects in-flight requests and stops the worker', async () => {
    const hang: Behavior = (msg, w) => {
      if (msg.type === 'transcribe') return
      happy(msg, w)
    }
    const { sup, workers } = setup([hang])
    await sup.ensureReady()
    const p = sup.transcribe(pcm)
    const assertion = expect(p).rejects.toMatchObject({ kind: 'stopped' })
    sup.shutdown()
    await assertion
    expect(workers[0].killed).toBe(true)
  })

  it('shutdown during a GPU load is not a GPU crash: no CPU fallback, no respawn', async () => {
    const hangLoad: Behavior = (msg, w) => {
      if (msg.type === 'load') return
      happy(msg, w)
    }
    const { sup, workers, events, forceChanges } = setup([hangLoad])
    const p = sup.ensureReady()
    const assertion = expect(p).rejects.toMatchObject({ kind: 'stopped' })
    sup.shutdown()
    await assertion
    expect(workers).toHaveLength(1)
    expect(sup.running).toBe(false)
    expect(sup.isForcedCpu).toBe(false)
    expect(forceChanges).toEqual([])
    expect(events.some((e) => e.type === 'fallback-cpu')).toBe(false)
  })
})

describe('EngineSupervisor devices and idle setting', () => {
  const devs = [{ id: 'gpu0', name: 'Vulkan0', description: 'RTX', kind: 'gpu' as const, memoryFree: 1 }]
  const probeBehavior: Behavior = (msg, w) => {
    if (msg.type === 'devices') w.reply({ id: msg.id, ok: true, result: devs })
  }

  it('probes devices with a short-lived worker that is stopped afterwards', async () => {
    const { sup, workers } = setup([probeBehavior])
    expect(await sup.devices()).toEqual(devs)
    expect(workers).toHaveLength(1)
    expect(workers[0].killed).toBe(true)
    expect(sup.running).toBe(false)
  })

  it('reuses the running worker for the probe', async () => {
    const both: Behavior = (msg, w) => (msg.type === 'devices' ? probeBehavior(msg, w) : happy(msg, w))
    const { sup, workers } = setup([both])
    await sup.ensureReady()
    expect(await sup.devices()).toEqual(devs)
    expect(workers).toHaveLength(1)
    expect(workers[0].killed).toBe(false)
  })

  it('a crashing probe rejects instead of hanging', async () => {
    const die: Behavior = (msg, w) => {
      if (msg.type === 'devices') w.crash(3)
    }
    const { sup } = setup([die])
    await expect(sup.devices()).rejects.toMatchObject({ kind: 'crashed' })
  })

  it('a hung probe times out', async () => {
    const hang: Behavior = () => {}
    const { sup, workers } = setup([hang])
    const p = sup.devices()
    const assertion = expect(p).rejects.toMatchObject({ kind: 'timeout' })
    await vi.advanceTimersByTimeAsync(61_000)
    await assertion
    expect(workers[0].killed).toBe(true)
  })

  it('idle time 0 means the engine never exits on idle', async () => {
    const { sup, workers } = setup([], { idleMs: 0 })
    await sup.transcribe(pcm)
    vi.advanceTimersByTime(24 * 3600_000)
    expect(workers[0].killed).toBe(false)
    sup.setIdleMs(1000)
    vi.advanceTimersByTime(1001)
    expect(workers[0].killed).toBe(true)
  })
})

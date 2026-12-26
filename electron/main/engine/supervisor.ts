/**
 * EngineSupervisor: owns the speech engine worker process.
 *
 * - Starts the worker lazily and loads the model on first use.
 * - Exits the worker after `idleMs` of no use (returns all model RAM to the OS).
 * - Deadlines per request (a hung GPU call is killed, not waited on forever).
 * - A crash or hang while on the GPU forces CPU from then on (retry once on CPU).
 * - Never feeds audio for a session that has ended.
 *
 * It does not import Electron: the worker is created through an injected `spawn`, so the
 * whole thing is unit-tested with a fake worker.
 */
import type { DeviceInfo, EngineBackend, LoadSpec, LoadedInfo, ToMain, ToWorker } from '../../../shared/dictation/engineProtocol'

export interface WorkerHandle {
  post(msg: ToWorker): void
  kill(): void
  onMessage(cb: (msg: ToMain) => void): void
  onExit(cb: (code: number | null) => void): void
}

export type EngineEvent =
  | { type: 'idle-exit' }
  /** The worker died or hung; `usedGpu` says whether the next start is forced onto CPU. */
  | { type: 'crashed'; reason: string; forcedCpu: boolean }
  | { type: 'fallback-cpu'; reason: string }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string }

export class EngineError extends Error {
  constructor(
    public readonly kind: 'timeout' | 'crashed' | 'no-model' | 'engine' | 'stopped',
    message: string,
    public readonly detail?: { name: string }
  ) {
    super(message)
    this.name = 'EngineError'
  }
}

export interface SupervisorOptions {
  spawn: () => WorkerHandle
  /** Worker exits after this long idle. Default 2 minutes (set by the dictation settings). */
  idleMs?: number
  /** Persisted "a GPU run crashed or hung last time" marker. */
  forceCpu?: boolean
  onForceCpuChange?: (forced: boolean) => void
}

const SAMPLE_RATE = 16_000
const LOAD_TIMEOUT_MS = 180_000
const STREAM_CALL_FLOOR = { gpu: 30_000, cpu: 120_000 }
const RUN_FLOOR = { gpu: 60_000, cpu: 300_000 }
const RUN_FACTOR = { gpu: 10, cpu: 20 }

type WithoutId<T> = T extends { id: number } ? Omit<T, 'id'> : never

interface Pending {
  resolve: (v: unknown) => void
  reject: (e: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class EngineSupervisor {
  private worker: WorkerHandle | null = null
  private nextId = 1
  private pending = new Map<number, Pending>()
  private loaded: LoadedInfo | null = null
  private spec: LoadSpec | null = null
  private activeSession: number | null = null
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private forceCpu: boolean
  private ready: Promise<LoadedInfo> | null = null
  private textCbs = new Set<(session: number, full: string) => void>()
  private eventCbs = new Set<(e: EngineEvent) => void>()
  private idleMs: number

  constructor(private readonly opts: SupervisorOptions) {
    this.idleMs = opts.idleMs && opts.idleMs > 0 ? opts.idleMs : opts.idleMs === 0 ? Number.POSITIVE_INFINITY : 5 * 60_000
    this.forceCpu = opts.forceCpu ?? false
  }

  onText(cb: (session: number, full: string) => void): () => void {
    this.textCbs.add(cb)
    return () => this.textCbs.delete(cb)
  }
  onEvent(cb: (e: EngineEvent) => void): () => void {
    this.eventCbs.add(cb)
    return () => this.eventCbs.delete(cb)
  }

  get info(): LoadedInfo | null {
    return this.loaded
  }
  get running(): boolean {
    return this.worker !== null
  }
  get isForcedCpu(): boolean {
    return this.forceCpu
  }

  /** Change the idle-exit time (0 or less = never exit on idle). */
  setIdleMs(ms: number): void {
    this.idleMs = ms > 0 ? ms : Number.POSITIVE_INFINITY
    this.touch()
  }

  /** Choose the model. Does not start the worker; the next call that needs it does. */
  configure(spec: LoadSpec): void {
    const changed = !this.spec || this.spec.modelPath !== spec.modelPath || this.spec.backend !== spec.backend
    this.spec = spec
    if (changed && this.worker) this.killWorker('reconfigured')
  }

  /** Start the worker and load the model if needed. Safe to call repeatedly (pre-warm on key-down). */
  ensureReady(): Promise<LoadedInfo> {
    if (this.loaded && this.worker) {
      this.touch()
      return Promise.resolve(this.loaded)
    }
    if (this.ready) return this.ready
    if (!this.spec) return Promise.reject(new EngineError('no-model', 'No model selected'))
    const p = this.startAndLoad().finally(() => {
      if (this.ready === p) this.ready = null
    })
    this.ready = p
    return p
  }

  /**
   * List compute devices. Uses the running worker if there is one; otherwise starts a short-lived
   * model-less worker and stops it again, so a hung driver cannot hold up dictation (Handy does the same).
   */
  async devices(): Promise<DeviceInfo[]> {
    if (this.worker) return (await this.request({ type: 'devices' }, LOAD_TIMEOUT_MS)) as DeviceInfo[]
    const probe = this.opts.spawn()
    return new Promise<DeviceInfo[]>((resolve, reject) => {
      const timer = setTimeout(() => finish(new EngineError('timeout', 'Device probe timed out')), 60_000)
      const finish = (r: DeviceInfo[] | EngineError): void => {
        clearTimeout(timer)
        probe.kill()
        if (r instanceof EngineError) reject(r)
        else resolve(r)
      }
      probe.onMessage((m) => {
        if (!('id' in m) || m.id !== 0) return
        if (m.ok) finish(m.result as DeviceInfo[])
        else finish(new EngineError('engine', m.error.message, { name: m.error.name }))
      })
      probe.onExit((code) => finish(new EngineError('crashed', `Device probe exited (code ${code ?? 'null'})`)))
      probe.post({ id: 0, type: 'devices' })
    })
  }

  async transcribe(pcm: Float32Array): Promise<string> {
    await this.ensureReady()
    const seconds = pcm.length / SAMPLE_RATE
    return (await this.request({ type: 'transcribe', pcm }, this.runDeadline(seconds))) as string
  }

  async beginStream(session: number): Promise<void> {
    await this.ensureReady()
    this.activeSession = session
    this.clearIdle()
    await this.request({ type: 'streamBegin', session }, this.callFloor())
  }

  /** Drops the chunk when its session is not the active one. */
  feed(session: number, pcm: Float32Array): void {
    if (session !== this.activeSession || !this.worker) return
    this.worker.post({ type: 'feed', session, pcm })
  }

  async endStream(session: number): Promise<string> {
    if (session !== this.activeSession) throw new EngineError('engine', 'No active stream for this session')
    this.activeSession = null
    try {
      const text = (await this.request({ type: 'streamEnd', session }, this.callFloor())) as string
      return text
    } finally {
      this.touch()
    }
  }

  cancelStream(session: number): void {
    if (session !== this.activeSession) return
    this.activeSession = null
    this.worker?.post({ type: 'streamCancel', session })
    this.touch()
  }

  shutdown(): void {
    this.killWorker('shutdown')
  }

  // ---- internals -----------------------------------------------------------

  private effectiveBackend(): EngineBackend {
    if (!this.spec) return 'auto'
    return this.forceCpu ? 'cpu' : this.spec.backend
  }
  private onGpu(): boolean {
    return this.loaded !== null && !/^cpu$/i.test(this.loaded.backend)
  }
  private callFloor(): number {
    return this.onGpu() ? STREAM_CALL_FLOOR.gpu : STREAM_CALL_FLOOR.cpu
  }
  private runDeadline(audioSeconds: number): number {
    const k = this.onGpu() ? 'gpu' : 'cpu'
    return Math.max(RUN_FLOOR[k], audioSeconds * 1000 * RUN_FACTOR[k])
  }

  private emit(e: EngineEvent): void {
    for (const cb of this.eventCbs) cb(e)
  }

  private spawnWorker(): WorkerHandle {
    const w = this.opts.spawn()
    w.onMessage((m) => this.handleMessage(w, m))
    w.onExit((code) => this.handleExit(w, code))
    this.worker = w
    return w
  }

  private async startAndLoad(): Promise<LoadedInfo> {
    const spec = this.spec as LoadSpec
    const attempt = async (backend: EngineBackend): Promise<LoadedInfo> => {
      if (!this.worker) this.spawnWorker()
      const info = (await this.request({ type: 'load', spec: { ...spec, backend } }, LOAD_TIMEOUT_MS)) as LoadedInfo
      this.loaded = info
      this.touch()
      return info
    }
    try {
      return await attempt(this.effectiveBackend())
    } catch (e) {
      const wasGpuAttempt = this.effectiveBackend() !== 'cpu'
      // A GPU that cannot start (explicit or auto) is retried once on CPU; a missing/corrupt model is not.
      const retryable =
        wasGpuAttempt &&
        (e instanceof EngineError ? e.kind === 'timeout' || e.kind === 'crashed' || e.detail?.name === 'BackendError' : false)
      if (!retryable) throw e
      this.killWorker('gpu load failed')
      this.setForceCpu(true)
      this.emit({ type: 'fallback-cpu', reason: (e as Error).message })
      return attempt('cpu')
    }
  }

  private request(msg: WithoutId<ToWorker>, timeoutMs: number): Promise<unknown> {
    const w = this.worker
    if (!w) return Promise.reject(new EngineError('stopped', 'Engine is not running'))
    this.clearIdle()
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const wasGpu = this.onGpu() || this.effectiveBackend() !== 'cpu'
        this.failAll(new EngineError('timeout', `Engine did not answer within ${Math.round(timeoutMs / 1000)} s`), wasGpu)
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      w.post({ ...msg, id } as ToWorker)
    })
  }

  private handleMessage(w: WorkerHandle, m: ToMain): void {
    if (w !== this.worker) return
    if ('id' in m) {
      const p = this.pending.get(m.id)
      if (!p) return
      this.pending.delete(m.id)
      clearTimeout(p.timer)
      if (m.ok) p.resolve(m.result)
      else p.reject(new EngineError('engine', m.error.message, { name: m.error.name }))
      this.touch()
      return
    }
    switch (m.type) {
      case 'text':
        if (m.session === this.activeSession) for (const cb of this.textCbs) cb(m.session, m.full)
        return
      case 'log':
        this.emit({ type: 'log', level: m.level, message: m.message })
        return
      case 'streamError':
        this.emit({ type: 'log', level: 'error', message: `stream ${m.session}: ${m.error.name}: ${m.error.message}` })
        return
    }
  }

  private handleExit(w: WorkerHandle, code: number | null): void {
    if (w !== this.worker) return // an old worker we already replaced or killed on purpose
    this.worker = null
    this.loaded = null
    const hadWork = this.pending.size > 0 || this.activeSession !== null
    if (hadWork) this.failAll(new EngineError('crashed', `Engine process exited (code ${code ?? 'null'})`), true)
  }

  /** The worker is lost or hung: fail every request, kill it, and avoid the GPU next time. */
  private failAll(err: EngineError, wasGpu: boolean): void {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(err)
    }
    this.pending.clear()
    this.activeSession = null
    const forced = wasGpu && !/^cpu$/i.test(this.loaded?.backend ?? 'gpu')
    if (forced) this.setForceCpu(true)
    this.killWorker(err.message)
    this.emit({ type: 'crashed', reason: err.message, forcedCpu: this.forceCpu })
  }

  private setForceCpu(v: boolean): void {
    if (this.forceCpu === v) return
    this.forceCpu = v
    this.opts.onForceCpuChange?.(v)
  }

  private killWorker(_reason: string): void {
    const w = this.worker
    this.worker = null
    this.loaded = null
    this.clearIdle()
    for (const [, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new EngineError('stopped', 'Engine stopped'))
    }
    this.pending.clear()
    this.activeSession = null
    w?.kill()
  }

  private clearIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  /** Restart the idle countdown (only when nothing is running). */
  private touch(): void {
    this.clearIdle()
    if (!this.worker || this.activeSession !== null || this.pending.size > 0) return
    if (!Number.isFinite(this.idleMs)) return
    this.idleTimer = setTimeout(() => {
      if (this.activeSession !== null || this.pending.size > 0) return this.touch()
      this.killWorker('idle')
      this.emit({ type: 'idle-exit' })
    }, this.idleMs)
  }
}

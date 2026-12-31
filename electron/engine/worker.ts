/**
 * Engine worker: runs inside an Electron utilityProcess. It owns the transcribe-cpp model so
 * that a GPU hang or native crash can never take the app down, and so that exiting this
 * process hands every byte of model memory back to the OS (disposing in-process does not).
 *
 * One request at a time, in arrival order. The supervisor (electron/main/engine) owns timeouts
 * and restarts; this file only does the work and reports errors.
 */
import type { DeviceInfo, ToMain, ToWorker } from '../../shared/dictation/engineProtocol'

interface ParentPort {
  postMessage(message: ToMain): void
  on(event: 'message', cb: (e: { data: ToWorker }) => void): void
}
const port = (process as unknown as { parentPort: ParentPort }).parentPort

type Lib = typeof import('transcribe-cpp')
type Model = Awaited<ReturnType<Lib['TranscribeModel']['load']>>
type Stream = Awaited<ReturnType<ReturnType<Model['createSession']>['stream']>>

let model: Model | null = null
let stream: Stream | null = null
let streamSession = 0
let lastText = ''
let queue: Promise<void> = Promise.resolve()

const errOf = (e: unknown): { name: string; message: string } => {
  const x = e as { name?: string; constructor?: { name?: string }; message?: string }
  return { name: x?.constructor?.name ?? x?.name ?? 'Error', message: String(x?.message ?? e) }
}
const send = (m: ToMain): void => port.postMessage(m)
const log = (level: 'info' | 'warn' | 'error', message: string): void => send({ type: 'log', level, message })

async function closeStream(): Promise<void> {
  const s = stream
  stream = null
  lastText = ''
  try {
    s?.reset()
  } catch {
    /* already closed */
  }
}

async function handle(m: ToWorker): Promise<void> {
  switch (m.type) {
    case 'devices': {
      try {
        const lib: Lib = await import('transcribe-cpp')
        const list = await lib.getAvailableBackendsAsync()
        const devices: DeviceInfo[] = list.map((d) => ({
          id: d.deviceId ?? d.name,
          name: d.name,
          description: d.description,
          kind: d.deviceType === 'cpu' ? 'cpu' : d.deviceType === 'igpu' ? 'igpu' : 'gpu',
          memoryFree: d.memoryFree
        }))
        send({ id: m.id, ok: true, result: devices })
      } catch (e) {
        send({ id: m.id, ok: false, error: errOf(e) })
      }
      return
    }
    case 'load': {
      const t0 = performance.now()
      try {
        const lib: Lib = await import('transcribe-cpp')
        model?.dispose()
        model = await lib.TranscribeModel.load(m.spec.modelPath, { backend: m.spec.backend })
        send({
          id: m.id,
          ok: true,
          result: {
            backend: model.backend,
            device: model.device.description || model.device.name,
            streaming: model.capabilities.supportsStreaming,
            loadMs: Math.round(performance.now() - t0)
          }
        })
      } catch (e) {
        send({ id: m.id, ok: false, error: errOf(e) })
      }
      return
    }
    case 'transcribe': {
      try {
        if (!model) throw new Error('No model loaded')
        const r = await model.transcribe(m.pcm)
        send({ id: m.id, ok: true, result: r.text })
      } catch (e) {
        send({ id: m.id, ok: false, error: errOf(e) })
      }
      return
    }
    case 'streamBegin': {
      try {
        if (!model) throw new Error('No model loaded')
        await closeStream()
        stream = await model.createSession().stream({ commitPolicy: 'auto' })
        streamSession = m.session
        send({ id: m.id, ok: true })
      } catch (e) {
        send({ id: m.id, ok: false, error: errOf(e) })
      }
      return
    }
    case 'feed': {
      // Audio for a session that already ended is dropped: feeding after finalize throws.
      if (!stream || m.session !== streamSession) return
      try {
        await stream.feed(m.pcm)
        const full = stream.text.full
        if (full !== lastText) {
          lastText = full
          send({ type: 'text', session: m.session, full })
        }
      } catch (e) {
        send({ type: 'streamError', session: m.session, error: errOf(e) })
      }
      return
    }
    case 'streamEnd': {
      try {
        if (!stream || m.session !== streamSession) throw new Error('No active stream for this session')
        await stream.finalize()
        const text = stream.text.full
        await closeStream()
        send({ id: m.id, ok: true, result: text })
      } catch (e) {
        await closeStream()
        send({ id: m.id, ok: false, error: errOf(e) })
      }
      return
    }
    case 'streamCancel': {
      if (m.session === streamSession) await closeStream()
      return
    }
  }
}

port.on('message', ({ data }) => {
  queue = queue.then(() => handle(data)).catch((e) => log('error', `worker: ${errOf(e).message}`))
})
log('info', 'engine worker started')

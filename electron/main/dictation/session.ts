/**
 * DictationSession: runs one dictation at a time by executing the Effects of the pure controller.
 *
 * It knows nothing about Electron. Its collaborators (engine, microphone capture, paste, UI, timers) are
 * injected, so the whole flow (key down -> mic -> live text -> key up -> final text -> paste) is unit-tested
 * with fakes.
 *
 * Audio flow: capture chunks (100 ms) arrive via `onChunk`. Until the engine stream is ready they are held
 * and then flushed in order. After a stop request the microphone keeps running for `tailMs` so the last
 * word is not cut, then capture is stopped and the stream finalized.
 */
import { SAMPLE_RATE, SPEECH_RMS, concat, isDigitalSilence, level, looksIncomplete, rms, splitForBatch } from '../../../shared/dictation/audio'
import {
  DEFAULT_CONFIG,
  initialState,
  reduce,
  uiPhase,
  type ControllerConfig,
  type ControllerEvent,
  type ControllerState,
  type Effect
} from '../../../shared/dictation/controller'
import type { UiEvent } from '../../../shared/dictation/ipcTypes'
import type { DictationSettings } from '../../../shared/dictation/settings'
import { StreamTextTracker } from '../../../shared/dictation/streamText'

export interface EngineLike {
  /** Starts the engine / loads the model if needed. */
  ensureReady(): Promise<{ streaming: boolean }>
  beginStream(session: number): Promise<void>
  feed(session: number, pcm: Float32Array): void
  endStream(session: number): Promise<string>
  cancelStream(session: number): void
  transcribe(pcm: Float32Array): Promise<string>
  onText(cb: (session: number, full: string) => void): () => void
}

export interface CaptureLike {
  /** Start the microphone; chunks come back through `session.onChunk`, then `onCaptureStopped`. */
  start(session: number, deviceId: string): void
  stop(session: number): void
}

export interface SessionDeps {
  engine: EngineLike
  capture: CaptureLike
  /** Put the text into the focused app. */
  paste(text: string, session: number): Promise<void>
  /** Clean the raw transcript (fillers, vocabulary...). Must not throw; return the input on any problem. */
  postProcess?(text: string): string
  ui(event: UiEvent): void
  settings(): DictationSettings
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(handle: unknown): void
  now(): number
  log?(msg: string): void
}

const MAX_BATCH_SECONDS = 120
/** How long to wait for the renderer to confirm the microphone stopped, before finalizing anyway. */
const CAPTURE_STOP_WAIT_MS = 400
/** The microphone must deliver its first audio within this long, or the session fails instead of "listening" forever. */
const FIRST_AUDIO_MS = 6000
/** Once audio flows, a gap this long means the microphone died. */
const AUDIO_GAP_MS = 4000
/** Longest the engine may take to turn the audio into text (a cold GPU start alone can take ~25 s). */
const TRANSCRIBE_TIMEOUT_MS = 90_000
/** Still talking when the release tail ends: keep recording in steps of one chunk, at most this much longer. */
const TAIL_STEP_MS = 100
const TAIL_EXTRA_MAX_MS = 400

interface Current {
  id: number
  chunks: Float32Array[]
  held: Float32Array[]
  samples: number
  streaming: boolean | null // null until the engine answered
  streamReady: Promise<void>
  tracker: StreamTextTracker
  accepting: boolean
  stopTimer: unknown
  captureWait: unknown
  captureStopped: (() => void) | null
  failed: boolean
  lastChunkAt: number
  watchdog: unknown
  /** How much longer the release tail may still grow. */
  tailExtra: number
}

export class DictationSession {
  private state: ControllerState = initialState
  private cur: Current | null = null
  private unsubText: () => void

  constructor(private readonly d: SessionDeps) {
    this.unsubText = d.engine.onText((session, full) => this.onEngineText(session, full))
  }

  get controller(): ControllerState {
    return this.state
  }

  dispose(): void {
    this.unsubText()
  }

  // ---- inputs ------------------------------------------------------------------------------

  press(): void {
    this.dispatch({ type: 'press', at: this.d.now() })
  }
  release(): void {
    this.dispatch({ type: 'release', at: this.d.now() })
  }
  cancel(): void {
    this.dispatch({ type: 'cancel' })
  }

  /** A microphone chunk arrived from the renderer. */
  onChunk(session: number, pcm: Float32Array): void {
    const c = this.cur
    if (!c || c.id !== session || !c.accepting) return
    c.chunks.push(pcm)
    c.samples += pcm.length
    this.d.ui({ type: 'level', session, level: level(pcm) })
    if (c.streaming === true && c.held.length === 0) this.d.engine.feed(session, pcm)
    else if (c.streaming !== false) c.held.push(pcm) // batch mode keeps only c.chunks
    // Hard cap so a stuck key cannot fill memory.
    c.lastChunkAt = this.d.now()
    if (c.samples > MAX_BATCH_SECONDS * SAMPLE_RATE) this.dispatch({ type: 'forceStop' })
  }

  /** The renderer confirms it has stopped the microphone and sent its last chunk. */
  onCaptureStopped(session: number): void {
    const c = this.cur
    if (c && c.id === session) c.captureStopped?.()
  }

  /** The microphone could not start or died. */
  onCaptureFailed(session: number, message: string): void {
    const c = this.cur
    if (!c || c.id !== session) return
    this.fail(c, message)
  }

  // ---- machine -------------------------------------------------------------------------------

  private dispatch(e: ControllerEvent): void {
    const cfg = this.config()
    const r = reduce(this.state, e, cfg)
    this.state = r.state
    for (const eff of r.effects) this.run(eff)
    if (e.type === 'press' || e.type === 'release' || e.type === 'graceElapsed' || e.type === 'cancel') this.emitPhase()
  }

  private config(): ControllerConfig {
    const s = this.d.settings()
    return { ...DEFAULT_CONFIG, mode: s.mode, holdThresholdMs: s.holdThresholdMs }
  }

  private graceTimer: unknown = null

  private run(eff: Effect): void {
    switch (eff.type) {
      case 'startGraceTimer':
        this.graceTimer = this.d.setTimer(() => this.dispatch({ type: 'graceElapsed', at: this.d.now() }), eff.ms)
        return
      case 'clearGraceTimer':
        if (this.graceTimer) this.d.clearTimer(this.graceTimer)
        this.graceTimer = null
        return
      case 'startRecording':
        this.begin(eff.session)
        return
      case 'stopRecording':
        this.stopSoon(eff.session)
        return
      case 'cancelRecording':
        this.cancelNow(eff.session)
        return
    }
  }

  private emitPhase(): void {
    const p = uiPhase(this.state)
    if (p === 'idle') return
    // 'starting' is shown until the first audio arrives; the controller does not distinguish it.
    this.d.ui({ type: 'phase', phase: p, session: this.state.session })
  }

  // ---- recording -------------------------------------------------------------------------------

  private begin(id: number): void {
    const s = this.d.settings()
    const c: Current = {
      id,
      chunks: [],
      held: [],
      samples: 0,
      streaming: null,
      streamReady: Promise.resolve(),
      tracker: new StreamTextTracker({ agree: 2, holdBack: 1 }),
      accepting: true,
      stopTimer: null,
      captureWait: null,
      captureStopped: null,
      failed: false,
      lastChunkAt: 0,
      watchdog: null,
      tailExtra: TAIL_EXTRA_MAX_MS
    }
    this.cur = c
    this.watch(c, FIRST_AUDIO_MS)
    this.d.ui({ type: 'phase', phase: 'starting', session: id })
    this.d.capture.start(id, s.microphoneId)
    // Start the engine at the same time as the microphone: model load overlaps with speaking.
    c.streamReady = this.d.engine
      .ensureReady()
      .then(async (info) => {
        if (c.failed || this.cur !== c) return
        // Live text is only worth its cost when the pill is there to show it; otherwise transcribe once at the end.
        c.streaming = info.streaming && s.showPill
        if (c.streaming) {
          await this.d.engine.beginStream(id)
          if (c.failed || this.cur !== c) return
          for (const h of c.held.splice(0)) this.d.engine.feed(id, h)
        }
      })
      .catch((e: Error) => {
        if (this.cur !== c) return
        this.fail(c, e.message)
      })
  }

  /** Fails the session if the microphone never starts, or goes quiet (no chunks at all) while recording. */
  private watch(c: Current, ms: number): void {
    c.watchdog = this.d.setTimer(() => {
      if (c.failed || !c.accepting || this.cur !== c) return
      const first = c.chunks.length === 0
      if (first || this.d.now() - c.lastChunkAt > AUDIO_GAP_MS) {
        this.fail(c, first ? 'The microphone did not start. Check it in Windows sound settings.' : 'The microphone stopped sending audio.')
        return
      }
      this.watch(c, AUDIO_GAP_MS)
    }, ms)
  }

  private fail(c: Current, message: string): void {
    if (c.failed) return
    c.failed = true
    this.d.log?.(`session ${c.id} failed: ${message}`)
    this.d.ui({ type: 'phase', phase: 'error', session: c.id, message })
    this.teardown(c)
    if (this.state.stage === 'recording') this.dispatch({ type: 'startFailed', session: c.id })
    else if (this.state.stage === 'processing') this.dispatch({ type: 'finished', session: c.id })
    this.idleLater(c.id)
  }

  /** Errors and "didn't catch that" end without another key press, so tell the UI to go idle after a moment. */
  private idleLater(id: number): void {
    this.d.setTimer(() => {
      if (!this.cur || this.cur.id === id) this.d.ui({ type: 'phase', phase: 'idle', session: id })
    }, 2200)
  }

  private teardown(c: Current): void {
    c.accepting = false
    if (c.stopTimer) this.d.clearTimer(c.stopTimer)
    if (c.captureWait) this.d.clearTimer(c.captureWait)
    if (c.watchdog) this.d.clearTimer(c.watchdog)
    this.d.capture.stop(c.id)
    this.d.engine.cancelStream(c.id)
  }

  private cancelNow(id: number): void {
    const c = this.cur
    if (!c || c.id !== id) return
    this.teardown(c)
    this.cur = null
    this.d.ui({ type: 'phase', phase: 'idle', session: id })
  }

  private stopSoon(id: number): void {
    const c = this.cur
    if (!c || c.id !== id) return
    const tail = Math.max(0, this.d.settings().tailMs)
    c.stopTimer = this.d.setTimer(() => this.tailEnd(c, tail > 0), tail)
  }

  /** The tail is over. If the last chunk is still speech, the last word is not finished: wait one more chunk. */
  private tailEnd(c: Current, mayGrow: boolean): void {
    const last = c.chunks[c.chunks.length - 1]
    const live = this.d.now() - c.lastChunkAt <= TAIL_STEP_MS * 1.5
    if (mayGrow && c.tailExtra > 0 && live && last && rms(last) > SPEECH_RMS) {
      c.tailExtra -= TAIL_STEP_MS
      c.stopTimer = this.d.setTimer(() => this.tailEnd(c, true), TAIL_STEP_MS)
      return
    }
    void this.finish(c)
  }

  // ---- finishing -------------------------------------------------------------------------------

  private async finish(c: Current): Promise<void> {
    if (c.failed) return
    // 1. stop the microphone and wait (briefly) for its last chunk
    await new Promise<void>((resolve) => {
      c.captureStopped = resolve
      c.captureWait = this.d.setTimer(resolve, CAPTURE_STOP_WAIT_MS)
      this.d.capture.stop(c.id)
    })
    if (c.captureWait) this.d.clearTimer(c.captureWait)
    c.accepting = false
    if (c.watchdog) this.d.clearTimer(c.watchdog)
    if (c.failed) return

    this.d.ui({ type: 'phase', phase: 'processing', session: c.id })
    let giveUp: unknown = null
    try {
      const timeout = new Promise<never>((_, reject) => {
        giveUp = this.d.setTimer(() => reject(new Error('Transcribing took too long. Try again.')), TRANSCRIBE_TIMEOUT_MS)
      })
      timeout.catch(() => undefined)
      await Promise.race([this.transcribeAndDeliver(c), timeout])
    } catch (e) {
      this.fail(c, (e as Error).message)
      return
    } finally {
      if (giveUp) this.d.clearTimer(giveUp)
    }
    if (c.failed) return
    if (this.cur === c) this.cur = null
    this.dispatch({ type: 'finished', session: c.id })
  }

  private async transcribeAndDeliver(c: Current): Promise<void> {
      await c.streamReady
      if (c.failed) return
      let text: string
      if (c.streaming) {
        for (const h of c.held.splice(0)) this.d.engine.feed(c.id, h)
        text = await this.d.engine.endStream(c.id)
        // A stream can drop a phrase. When the text is thin for the speech heard, read the whole clip too and keep the fuller one.
        if (looksIncomplete(c.chunks, text)) {
          const whole = await this.transcribeWhole(c)
          if (whole.split(/\s+/).filter(Boolean).length > text.split(/\s+/).filter(Boolean).length) text = whole
        }
      } else {
        text = await this.transcribeWhole(c)
      }
      await this.deliver(c, text)
  }

  private async transcribeWhole(c: Current): Promise<string> {
    const parts = []
    for (const piece of splitForBatch(concat(c.chunks), 30)) parts.push((await this.d.engine.transcribe(piece)).trim())
    return parts.filter(Boolean).join(' ')
  }

  private async deliver(c: Current, raw: string): Promise<void> {
    if (c.failed) return // given up on (timeout, mic): never paste late into whatever is focused now
    let text = raw.trim()
    if (this.d.postProcess && text) {
      try {
        text = this.d.postProcess(text).trim() || text
      } catch {
        /* a cleanup bug must never discard a good transcript */
      }
    }
    if (!text) {
      const muted = isDigitalSilence(c.chunks)
      this.d.ui({ type: 'phase', phase: muted ? 'muted' : 'no-speech', session: c.id })
      this.idleLater(c.id)
      return
    }
    this.d.ui({ type: 'text', session: c.id, ...c.tracker.finish(text) })
    await this.d.paste(text, c.id)
    this.d.ui({ type: 'result', session: c.id, text }) // after the paste, so "Pasted" is only shown once it happened
    this.d.ui({ type: 'phase', phase: 'idle', session: c.id })
  }

  private onEngineText(session: number, full: string): void {
    const c = this.cur
    if (!c || c.id !== session || c.failed) return
    this.d.ui({ type: 'text', session, ...c.tracker.update(full) })
  }
}

export type { UiEvent, UiPhase } from '../../../shared/dictation/ipcTypes'

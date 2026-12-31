/**
 * Microphone capture for dictation (renderer side).
 *
 * getUserMedia -> AudioContext at 16 kHz -> AudioWorklet that posts 100 ms mono Float32 chunks.
 * Chunks go to the main process, which feeds the speech engine.
 *
 * Start-up latency matters: opening the microphone can take a few hundred ms and would cut the first
 * word. After a dictation the microphone stays open (silent, nothing sent) for WARM_MS; while warm a
 * 450 ms rolling pre-roll is kept in memory only, and is sent first when the next dictation starts.
 * Nothing is stored; after WARM_MS the microphone is released and the Windows mic indicator goes off.
 */
import { PrerollBuffer, SAMPLE_RATE, isMissingMic } from '../../shared/dictation/audio'

export const WARM_MS = 20_000
const PREROLL_SAMPLES = Math.round(0.45 * SAMPLE_RATE)

/** The worklet lives in public/hovr-chunker.js. A blob URL is blocked when the page is loaded from file://. */
const WORKLET_URL = new URL('./hovr-chunker.js', document.baseURI).href

export interface CaptureSink {
  chunk(session: number, pcm: Float32Array): void
  stopped(session: number): void
  failed(session: number, message: string): void
}

interface Open {
  stream: MediaStream
  ctx: AudioContext
  node: AudioWorkletNode
  deviceId: string
}

export class Capture {
  private open: Open | null = null
  private opening: Promise<Open> | null = null
  private session: number | null = null
  private preroll = new PrerollBuffer(PREROLL_SAMPLES)
  private warmTimer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly sink: CaptureSink) {}

  /** Begin delivering audio for `session`. */
  async start(session: number, deviceId: string): Promise<void> {
    this.session = session
    this.clearWarm()
    try {
      // A saved microphone that is gone falls back to the system default rather than failing the dictation.
      const o = await this.ensureOpen(deviceId).catch((e) => (deviceId && isMissingMic(e) ? this.ensureOpen('') : Promise.reject(e)))
      if (this.session !== session) return
      // Pre-roll first (what was said just before the key went down), then live audio.
      for (const c of this.preroll.drain()) this.sink.chunk(session, c)
      o.node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (this.session === session) this.sink.chunk(session, e.data)
      }
    } catch (e) {
      this.session = null
      this.sink.failed(session, describeError(e))
    }
  }

  /** Stop delivering audio. The microphone stays warm for a while. */
  stop(session: number): void {
    if (this.session !== session) return
    this.session = null
    this.sink.stopped(session)
    this.armWarm()
  }

  dispose(): void {
    this.clearWarm()
    this.release()
  }

  // ---- internals -----------------------------------------------------------------------------

  private async ensureOpen(deviceId: string): Promise<Open> {
    if (this.open && this.open.deviceId === deviceId && this.open.stream.active) return this.open
    if (this.open) this.release()
    if (this.opening) return this.opening
    this.opening = this.openNow(deviceId).finally(() => (this.opening = null))
    this.open = await this.opening
    return this.open
  }

  private async openNow(deviceId: string): Promise<Open> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    })
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
    await ctx.audioWorklet.addModule(WORKLET_URL)
    const node = new AudioWorkletNode(ctx, 'hovr-chunker')
    ctx.createMediaStreamSource(stream).connect(node)
    // While idle (warm) keep only the rolling pre-roll.
    node.port.onmessage = (e: MessageEvent<Float32Array>) => this.preroll.push(e.data)
    stream.getAudioTracks()[0]?.addEventListener('ended', () => {
      const s = this.session
      this.release()
      if (s !== null) {
        this.session = null
        this.sink.failed(s, 'The microphone was disconnected.')
      }
    })
    return { stream, ctx, node, deviceId }
  }

  private armWarm(): void {
    this.clearWarm()
    const o = this.open
    if (o) o.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.preroll.push(e.data)
    this.warmTimer = setTimeout(() => this.release(), WARM_MS)
  }

  private clearWarm(): void {
    if (this.warmTimer) clearTimeout(this.warmTimer)
    this.warmTimer = null
  }

  private release(): void {
    const o = this.open
    this.open = null
    this.preroll.clear()
    if (!o) return
    o.stream.getTracks().forEach((t) => t.stop())
    void o.ctx.close().catch(() => undefined)
  }
}

export function describeError(e: unknown): string {
  const err = e as { name?: string; message?: string }
  switch (err?.name) {
    case 'NotAllowedError':
      return 'Microphone access is blocked. Allow microphone access for desktop apps in Windows Settings > Privacy.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'The selected microphone was not found.'
    case 'NotReadableError':
      return 'The microphone is in use by another app.'
    default:
      return err?.message ? `Microphone error: ${err.message}` : 'Could not start the microphone.'
  }
}

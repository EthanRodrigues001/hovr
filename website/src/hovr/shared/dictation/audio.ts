/** Small pure audio helpers for dictation (16 kHz mono Float32 PCM). */

export const SAMPLE_RATE = 16_000
/** One capture chunk = 100 ms. */
export const CHUNK_SAMPLES = 1600

export function rms(pcm: Float32Array): number {
  if (pcm.length === 0) return 0
  let s = 0
  for (let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i]
  return Math.sqrt(s / pcm.length)
}

/**
 * A 100 ms chunk louder than this counts as speech.
 * shortcut: plain loudness, so a loud cough counts too; it only decides whether to keep recording a moment longer
 * or to double-check the text, never what is pasted. Upgrade to the engine's voice detector if that ever matters.
 */
export const SPEECH_RMS = 0.02

/** Seconds of speech-loud audio, from 100 ms chunks. */
export function speechSeconds(chunks: readonly Float32Array[]): number {
  return chunks.filter((c) => rms(c) > SPEECH_RMS).length * (CHUNK_SAMPLES / SAMPLE_RATE)
}

/**
 * The text has far fewer words than the speech heard: a stream that dropped a phrase.
 * A normal speaking pace is two or three words a second, so under one word per second of speech is suspect.
 */
export function looksIncomplete(chunks: readonly Float32Array[], text: string): boolean {
  const seconds = speechSeconds(chunks)
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return seconds >= 1.5 && words < seconds
}

/** getUserMedia could not find the chosen microphone (unplugged, or its id changed). */
export function isMissingMic(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name
  return name === 'NotFoundError' || name === 'OverconstrainedError'
}

/** 0..1 loudness for the notch animation: gentle curve so quiet speech still moves it. */
export function level(pcm: Float32Array): number {
  const r = rms(pcm)
  if (r <= 0) return 0
  // ~ -60 dB floor to -10 dB ceiling
  const db = 20 * Math.log10(r)
  return Math.min(1, Math.max(0, (db + 60) / 50))
}

/** True when every sample is (almost) exactly zero: a muted or disconnected microphone, not just silence. */
export function isDigitalSilence(chunks: readonly Float32Array[]): boolean {
  let any = false
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++) {
      any = true
      if (Math.abs(c[i]) > 1e-5) return false
    }
  }
  return any
}

export function concat(chunks: readonly Float32Array[]): Float32Array {
  let n = 0
  for (const c of chunks) n += c.length
  const out = new Float32Array(n)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

/** Keeps the most recent `maxSamples` of audio (pre-roll while the microphone is warm). */
export class PrerollBuffer {
  private chunks: Float32Array[] = []
  private samples = 0
  constructor(private readonly maxSamples: number) {}

  push(chunk: Float32Array): void {
    this.chunks.push(chunk)
    this.samples += chunk.length
    while (this.chunks.length > 1 && this.samples - this.chunks[0].length >= this.maxSamples) {
      this.samples -= (this.chunks.shift() as Float32Array).length
    }
  }

  /** Returns what is buffered (oldest first) and empties the buffer. */
  drain(): Float32Array[] {
    const out = this.chunks
    this.chunks = []
    this.samples = 0
    return out
  }

  clear(): void {
    this.drain()
  }

  get length(): number {
    return this.samples
  }
}

/** Cut long audio into pieces of at most `maxSeconds` (whole-clip batch fallback for non-streaming models). */
export function splitForBatch(pcm: Float32Array, maxSeconds = 30): Float32Array[] {
  const size = maxSeconds * SAMPLE_RATE
  if (pcm.length <= size) return [pcm]
  const out: Float32Array[] = []
  for (let i = 0; i < pcm.length; i += size) out.push(pcm.subarray(i, Math.min(pcm.length, i + size)))
  return out
}

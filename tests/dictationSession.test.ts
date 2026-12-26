import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DictationSession, type CaptureLike, type EngineLike, type SessionDeps, type UiEvent } from '../electron/main/dictation/session'
import { DEFAULT_DICTATION, type DictationSettings } from '../shared/dictation/settings'

const chunk = (v = 0.1, n = 1600): Float32Array => new Float32Array(n).fill(v)

class FakeEngine implements EngineLike {
  streaming = true
  failReady: Error | null = null
  readyGate: Promise<void> = Promise.resolve()
  calls: string[] = []
  fed: Array<[number, number]> = []
  finalText = 'hello world'
  batchTexts: string[] = []
  textCb: ((s: number, f: string) => void) | null = null
  async ensureReady() {
    this.calls.push('ensureReady')
    await this.readyGate
    if (this.failReady) throw this.failReady
    return { streaming: this.streaming }
  }
  async beginStream(s: number) {
    this.calls.push(`begin:${s}`)
  }
  feed(s: number, pcm: Float32Array) {
    this.fed.push([s, pcm[0]])
  }
  async endStream(s: number) {
    this.calls.push(`end:${s}`)
    return this.finalText
  }
  cancelStream(s: number) {
    this.calls.push(`cancel:${s}`)
  }
  async transcribe(pcm: Float32Array) {
    this.calls.push(`transcribe:${pcm.length}`)
    return this.batchTexts.shift() ?? 'batch text'
  }
  onText(cb: (s: number, f: string) => void) {
    this.textCb = cb
    return () => {
      this.textCb = null
    }
  }
}

class FakeCapture implements CaptureLike {
  started: Array<[number, string]> = []
  stopped: number[] = []
  onStop: (s: number) => void = () => {}
  start(s: number, d: string) {
    this.started.push([s, d])
  }
  stop(s: number) {
    this.stopped.push(s)
    queueMicrotask(() => this.onStop(s))
  }
}

function setup(over: Partial<DictationSettings> = {}) {
  const engine = new FakeEngine()
  const capture = new FakeCapture()
  const ui: UiEvent[] = []
  const pasted: string[] = []
  const deps: SessionDeps = {
    engine,
    capture,
    paste: async (t) => {
      pasted.push(t)
    },
    ui: (e) => ui.push(e),
    settings: () => ({ ...DEFAULT_DICTATION, mode: 'hold', tailMs: 200, ...over }),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now()
  }
  const session = new DictationSession(deps)
  capture.onStop = (s) => session.onCaptureStopped(s)
  const phases = () => ui.filter((e): e is Extract<UiEvent, { type: 'phase' }> => e.type === 'phase').map((e) => e.phase)
  return { session, engine, capture, ui, pasted, phases, deps }
}

/** Hold the key for `ms`, feeding one chunk per 100 ms, then release and let everything settle. */
async function dictate(s: ReturnType<typeof setup>, ms = 500, value = 0.1): Promise<void> {
  s.session.press()
  await vi.advanceTimersByTimeAsync(0)
  const id = s.session.controller.session
  for (let t = 0; t < ms; t += 100) {
    s.session.onChunk(id, chunk(value))
    await vi.advanceTimersByTimeAsync(100)
  }
  s.session.release()
  await vi.advanceTimersByTimeAsync(2000)
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('DictationSession: happy path', () => {
  it('records while held, streams audio to the engine, then pastes the final text', async () => {
    const s = setup()
    await dictate(s, 500)
    expect(s.capture.started).toEqual([[1, '']])
    expect(s.capture.stopped).toContain(1)
    expect(s.engine.calls).toEqual(['ensureReady', 'begin:1', 'end:1'])
    expect(s.engine.fed.length).toBe(5)
    expect(s.pasted).toEqual(['hello world'])
    expect(s.session.controller.stage).toBe('idle')
    expect(s.phases()).toEqual(expect.arrayContaining(['starting', 'listening', 'processing', 'idle']))
  })

  it('passes the chosen microphone to the capture', async () => {
    const s = setup({ microphoneId: 'mic-42' })
    await dictate(s, 200)
    expect(s.capture.started[0]).toEqual([1, 'mic-42'])
  })

  it('holds chunks that arrive before the engine is ready, then flushes them in order', async () => {
    const s = setup()
    let open!: () => void
    s.engine.readyGate = new Promise<void>((r) => (open = r))
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.onChunk(1, chunk(0.1))
    s.session.onChunk(1, chunk(0.2))
    expect(s.engine.fed).toEqual([])
    open()
    await vi.advanceTimersByTimeAsync(0)
    expect(s.engine.fed).toEqual([[1, expect.closeTo(0.1, 5)], [1, expect.closeTo(0.2, 5)]])
    s.session.onChunk(1, chunk(0.3))
    expect(s.engine.fed.at(-1)).toEqual([1, expect.closeTo(0.3, 5)])
    s.session.release()
    await vi.advanceTimersByTimeAsync(2000)
    expect(s.pasted).toEqual(['hello world'])
  })

  it('shows live text as grey then white', async () => {
    const s = setup()
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.engine.textCb?.(1, 'hello')
    s.engine.textCb?.(1, 'hello there')
    s.engine.textCb?.(1, 'hello there friend')
    const texts = s.ui.filter((e): e is Extract<UiEvent, { type: 'text' }> => e.type === 'text')
    expect(texts[0]).toMatchObject({ final: '', tentative: 'hello' })
    expect(texts.at(-1)).toMatchObject({ final: 'hello there', tentative: 'friend' })
    s.engine.textCb?.(99, 'stale session') // ignored
    expect(s.ui.filter((e) => e.type === 'text')).toHaveLength(3)
  })

  it('keeps the microphone running for the tail after release', async () => {
    const s = setup({ tailMs: 300 })
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.release()
    await vi.advanceTimersByTimeAsync(60) // grace
    expect(s.capture.stopped).toEqual([])
    await vi.advanceTimersByTimeAsync(250)
    expect(s.capture.stopped).toEqual([])
    await vi.advanceTimersByTimeAsync(100)
    expect(s.capture.stopped).toContain(1)
  })

  it('keeps recording while the last word is still being said, then stops', async () => {
    const s = setup({ tailMs: 200 })
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    const id = s.session.controller.session
    s.session.onChunk(id, chunk(0.1))
    await vi.advanceTimersByTimeAsync(60)
    s.session.release()
    await vi.advanceTimersByTimeAsync(60) // grace over, tail running
    for (let i = 0; i < 2; i++) {
      s.session.onChunk(id, chunk(0.1)) // still talking through the 200 ms tail
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(s.capture.stopped).toEqual([]) // the tail ended on speech, so it waits one more chunk
    s.session.onChunk(id, chunk(0.001)) // quiet: that was the end
    await vi.advanceTimersByTimeAsync(150)
    expect(s.capture.stopped).toContain(1)
  })

  it('never keeps recording more than 400 ms past the tail', async () => {
    const s = setup({ tailMs: 200 })
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    const id = s.session.controller.session
    s.session.release()
    await vi.advanceTimersByTimeAsync(60)
    for (let t = 0; t < 1000; t += 100) {
      s.session.onChunk(id, chunk(0.1)) // never goes quiet
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(s.capture.stopped).toContain(1)
  })

  it('emits a level for every chunk', async () => {
    const s = setup()
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.onChunk(1, chunk(0.2))
    expect(s.ui.some((e) => e.type === 'level' && e.level > 0)).toBe(true)
  })
})

describe('DictationSession: no streaming model', () => {
  it('transcribes the whole clip when released', async () => {
    const s = setup()
    s.engine.streaming = false
    await dictate(s, 300)
    expect(s.engine.calls).toEqual(['ensureReady', 'transcribe:4800'])
    expect(s.pasted).toEqual(['batch text'])
  })

  it('splits long clips into 30 s pieces and joins the text', async () => {
    const s = setup()
    s.engine.streaming = false
    s.engine.batchTexts = ['first part', 'second part']
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.onChunk(1, new Float32Array(16_000 * 40).fill(0.1))
    s.session.release()
    await vi.advanceTimersByTimeAsync(2000)
    expect(s.pasted).toEqual(['first part second part'])
  })
})

describe('DictationSession: a stream that drops a phrase', () => {
  it('uses the whole-clip text when the stream is thin for the speech heard', async () => {
    const s = setup()
    s.engine.finalText = 'only'
    s.engine.batchTexts = ['the full sentence that was said out loud today']
    await dictate(s, 2000)
    expect(s.pasted).toEqual(['the full sentence that was said out loud today'])
  })
  it('keeps the stream text when it is fuller, and does not read the clip twice for a good stream', async () => {
    const s = setup()
    s.engine.finalText = 'a normal sentence with plenty of words in it for two seconds of speech'
    await dictate(s, 2000)
    expect(s.pasted).toEqual([s.engine.finalText])
    expect(s.engine.calls.some((c) => c.startsWith('transcribe'))).toBe(false)
  })
})

describe('DictationSession: empty and failed', () => {
  it('no speech: nothing is pasted and the phase says so', async () => {
    const s = setup()
    s.engine.finalText = '   '
    await dictate(s, 300, 0.1)
    expect(s.pasted).toEqual([])
    expect(s.phases()).toContain('no-speech')
    expect(s.session.controller.stage).toBe('idle')
  })

  it('a microphone that sends only zeros is reported as muted', async () => {
    const s = setup()
    s.engine.finalText = ''
    await dictate(s, 300, 0)
    expect(s.phases()).toContain('muted')
    expect(s.pasted).toEqual([])
  })

  it('an engine that fails to start ends the session with an error and allows the next one', async () => {
    const s = setup()
    s.engine.failReady = new Error('model missing')
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    expect(s.ui.some((e) => e.type === 'phase' && e.phase === 'error' && e.message === 'model missing')).toBe(true)
    expect(s.capture.stopped).toContain(1)
    expect(s.session.controller.stage).toBe('idle')
    s.session.release()
    await vi.advanceTimersByTimeAsync(500)
    s.engine.failReady = null
    await dictate(s, 200)
    expect(s.pasted).toEqual(['hello world'])
  })

  it('goes idle a moment after an error, so the pill hides by itself', async () => {
    const s = setup()
    s.engine.failReady = new Error('model missing')
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    expect(s.phases()).not.toContain('idle')
    await vi.advanceTimersByTimeAsync(2500)
    expect(s.phases().at(-1)).toBe('idle')
  })

  it('says "result" only after the paste has happened', async () => {
    const s = setup()
    let resultBeforePaste = true
    s.deps.paste = async () => {
      resultBeforePaste = s.ui.some((e) => e.type === 'result')
    }
    await dictate(s, 200)
    expect(resultBeforePaste).toBe(false)
    expect(s.ui.some((e) => e.type === 'result')).toBe(true)
  })

  it('a paste failure is an error, not a stuck session', async () => {
    const s = setup()
    s.deps.paste = async () => {
      throw new Error('no focus')
    }
    await dictate(s, 200)
    expect(s.phases()).toContain('error')
    expect(s.session.controller.stage).toBe('idle')
  })

  it('a crashing cleanup step falls back to the raw text', async () => {
    const s = setup()
    s.deps.postProcess = () => {
      throw new Error('bug')
    }
    await dictate(s, 200)
    expect(s.pasted).toEqual(['hello world'])
  })

  it('applies the cleanup step', async () => {
    const s = setup()
    s.deps.postProcess = (t) => t.toUpperCase()
    await dictate(s, 200)
    expect(s.pasted).toEqual(['HELLO WORLD'])
  })

  it('a microphone failure mid-recording ends the session', async () => {
    const s = setup()
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.onCaptureFailed(1, 'device unplugged')
    expect(s.phases()).toContain('error')
    expect(s.session.controller.stage).toBe('idle')
    expect(s.pasted).toEqual([])
  })
})

describe('DictationSession: cancel, order and stale audio', () => {
  it('a microphone failure during the release tail does not jam dictation', async () => {
    const s = setup()
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.onChunk(1, chunk())
    await vi.advanceTimersByTimeAsync(400)
    s.session.release()
    await vi.advanceTimersByTimeAsync(100)
    s.session.onCaptureFailed(1, 'unplugged')
    await vi.advanceTimersByTimeAsync(3000)
    expect(s.session.controller.stage).toBe('idle')
    expect(s.pasted).toEqual([])
  })

  it('text that arrives after giving up is not pasted', async () => {
    const s = setup()
    let late: (t: string) => void = () => {}
    s.engine.endStream = () => new Promise<string>((r) => (late = r))
    await dictate(s)
    await vi.advanceTimersByTimeAsync(90_000)
    late('too late')
    await vi.advanceTimersByTimeAsync(0)
    expect(s.pasted).toEqual([])
  })

  it('Esc cancels a locked recording: nothing is pasted', async () => {
    const s = setup({ mode: 'toggle' })
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.release()
    s.session.onChunk(1, chunk())
    s.session.cancel()
    await vi.advanceTimersByTimeAsync(2000)
    expect(s.engine.calls).toContain('cancel:1')
    expect(s.capture.stopped).toContain(1)
    expect(s.pasted).toEqual([])
    expect(s.session.controller.stage).toBe('idle')
  })

  it('a press while the last clip is processing starts the next recording afterwards, in order', async () => {
    const s = setup()
    let release!: (t: string) => void
    s.engine.endStream = (sess: number) => {
      s.engine.calls.push(`end:${sess}`)
      return new Promise<string>((r) => (release = r))
    }
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.release()
    await vi.advanceTimersByTimeAsync(400)
    expect(s.session.controller.stage).toBe('processing')
    s.session.press() // remembered
    expect(s.capture.started).toHaveLength(1)
    release('first')
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(0)
    expect(s.pasted).toEqual(['first'])
    expect(s.capture.started).toHaveLength(2)
    expect(s.session.controller.session).toBe(2)
  })

  it('ignores chunks from other sessions and chunks after the clip was finalized', async () => {
    const s = setup()
    await dictate(s, 200)
    const before = s.engine.fed.length
    s.session.onChunk(1, chunk()) // finalized
    s.session.onChunk(7, chunk()) // never existed
    expect(s.engine.fed.length).toBe(before)
  })
})

describe('DictationSession: never stuck', () => {
  it('a microphone that never sends audio ends in an error, not "listening" forever', async () => {
    const s = setup()
    s.session.press()
    await vi.advanceTimersByTimeAsync(7000)
    expect(s.phases()).toContain('error')
    expect(s.session.controller.stage).toBe('idle')
  })

  it('a microphone that goes quiet mid-recording ends in an error', async () => {
    const s = setup({ mode: 'toggle' })
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.onChunk(1, chunk())
    await vi.advanceTimersByTimeAsync(12_000)
    expect(s.phases()).toContain('error')
    expect(s.session.controller.stage).toBe('idle')
  })

  it('an engine that never answers is given up on, and the next dictation can start', async () => {
    const s = setup()
    s.engine.endStream = () => new Promise<string>(() => undefined)
    await dictate(s)
    await vi.advanceTimersByTimeAsync(95_000)
    expect(s.phases()).toContain('error')
    expect(s.session.controller.stage).toBe('idle')
  })

  it('a locked recording is stopped at the length cap', async () => {
    const s = setup({ mode: 'toggle' })
    s.session.press()
    await vi.advanceTimersByTimeAsync(0)
    s.session.release()
    for (let i = 0; i < 1250; i++) s.session.onChunk(1, chunk())
    await vi.advanceTimersByTimeAsync(2000)
    expect(s.engine.calls).toContain('end:1')
  })
})

describe('DictationSession: pill off', () => {
  it('skips live transcription and transcribes once at the end', async () => {
    const s = setup({ showPill: false })
    await dictate(s)
    expect(s.engine.calls.some((c) => c.startsWith('begin:'))).toBe(false)
    expect(s.engine.fed).toEqual([])
    expect(s.pasted.length).toBe(1)
  })
})

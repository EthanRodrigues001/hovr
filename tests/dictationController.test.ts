import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CONFIG,
  RELEASE_GRACE_MS,
  initialState,
  reduce,
  uiPhase,
  type ControllerConfig,
  type ControllerEvent,
  type ControllerState,
  type Effect
} from '../shared/dictation/controller'

/** Run events through the machine, collecting every effect. */
function run(config: ControllerConfig, events: ControllerEvent[], from: ControllerState = initialState) {
  let state = from
  const effects: Effect[] = []
  for (const e of events) {
    const r = reduce(state, e, config)
    state = r.state
    effects.push(...r.effects)
  }
  return { state, effects }
}
const types = (effects: Effect[]) => effects.map((e) => e.type)

const hold: ControllerConfig = { mode: 'hold', holdThresholdMs: 300 }
const toggle: ControllerConfig = { mode: 'toggle', holdThresholdMs: 300 }
const hot = DEFAULT_CONFIG // hold-or-tap

/** A full press -> release -> grace sequence. */
const tap = (down: number, up: number): ControllerEvent[] => [
  { type: 'press', at: down },
  { type: 'release', at: up },
  { type: 'graceElapsed', at: up + RELEASE_GRACE_MS }
]

describe('hold mode', () => {
  it('records while held and stops on release', () => {
    const a = run(hold, [{ type: 'press', at: 0 }])
    expect(types(a.effects)).toEqual(['startRecording'])
    expect(uiPhase(a.state)).toBe('listening')
    const b = run(hold, [{ type: 'release', at: 900 }, { type: 'graceElapsed', at: 940 }], a.state)
    expect(types(b.effects)).toEqual(['startGraceTimer', 'stopRecording'])
    expect(uiPhase(b.state)).toBe('processing')
  })

  it('even a short tap stops (no lock)', () => {
    const r = run(hold, tap(0, 100))
    expect(types(r.effects)).toEqual(['startRecording', 'startGraceTimer', 'stopRecording'])
  })

  it('auto-repeat key-up/down inside the grace does not stop the recording', () => {
    const r = run(hold, [
      { type: 'press', at: 0 },
      { type: 'release', at: 500 },
      { type: 'press', at: 520 }, // synthesized repeat inside the grace
      { type: 'graceElapsed', at: 540 }
    ])
    expect(types(r.effects)).toEqual(['startRecording', 'startGraceTimer', 'clearGraceTimer'])
    expect(r.state.stage).toBe('recording')
  })

  it('Esc does nothing while a key is held', () => {
    const a = run(hold, [{ type: 'press', at: 0 }])
    const b = run(hold, [{ type: 'cancel' }], a.state)
    expect(b.effects).toEqual([])
    expect(b.state.stage).toBe('recording')
  })
})

describe('toggle mode', () => {
  it('first press starts, releases are ignored, next press stops', () => {
    const r = run(toggle, [
      { type: 'press', at: 0 },
      { type: 'release', at: 50 },
      { type: 'graceElapsed', at: 90 }
    ])
    expect(types(r.effects)).toEqual(['startRecording'])
    expect(uiPhase(r.state)).toBe('locked')
    const s = run(toggle, [{ type: 'press', at: 5000 }], r.state)
    expect(types(s.effects)).toEqual(['stopRecording'])
  })

  it('Esc cancels a locked recording and pastes nothing', () => {
    const a = run(toggle, [{ type: 'press', at: 0 }, { type: 'release', at: 40 }])
    const b = run(toggle, [{ type: 'cancel' }], a.state)
    expect(b.effects).toEqual([{ type: 'cancelRecording', session: 1 }])
    expect(b.state.stage).toBe('idle')
  })
})

describe('hold-or-tap mode', () => {
  it('a long hold records while held and stops on release', () => {
    const r = run(hot, tap(0, 1500))
    expect(types(r.effects)).toEqual(['startRecording', 'startGraceTimer', 'stopRecording'])
  })

  it('a short tap locks the recording on; the next press stops it', () => {
    const a = run(hot, tap(0, 120))
    expect(types(a.effects)).toEqual(['startRecording', 'startGraceTimer'])
    expect(uiPhase(a.state)).toBe('locked')
    const b = run(hot, [{ type: 'press', at: 4000 }], a.state)
    expect(types(b.effects)).toEqual(['stopRecording'])
    expect(uiPhase(b.state)).toBe('processing')
  })

  it('hold length is measured to the release, not to the end of the grace', () => {
    // released at 290 ms (a tap), grace ends at 330 ms: still a tap
    const r = run(hot, tap(0, 290))
    expect(r.state.locked).toBe(true)
  })

  it('Esc cancels a tapped (locked) recording', () => {
    const a = run(hot, tap(0, 100))
    const b = run(hot, [{ type: 'cancel' }], a.state)
    expect(types(b.effects)).toEqual(['cancelRecording'])
    expect(b.state.stage).toBe('idle')
  })

  it('a second tap while locked does not restart; it stops', () => {
    const a = run(hot, tap(0, 100))
    const b = run(hot, tap(2000, 2100), a.state)
    expect(types(b.effects)).toEqual(['stopRecording'])
  })
})

describe('busy pipeline', () => {
  const busy = (config: ControllerConfig) => run(config, [...tap(0, 1000)]).state // processing, session 1

  it('a press while processing is remembered and replayed when it drains (toggle)', () => {
    const a = busy(toggle) // toggle: press started, release ignored -> still recording, so stop first
    const stopped = run(toggle, [{ type: 'press', at: 1500 }], a)
    expect(stopped.state.stage).toBe('processing')
    const p = run(toggle, [{ type: 'press', at: 1600 }], stopped.state)
    expect(p.state.remembered).not.toBeNull()
    expect(p.effects).toEqual([])
    const done = run(toggle, [{ type: 'finished', session: 1 }], p.state)
    expect(types(done.effects)).toEqual(['startRecording'])
    expect(done.state.session).toBe(2)
  })

  it('a held press while processing starts a recording when the pipeline drains', () => {
    const a = busy(hold)
    expect(a.stage).toBe('processing')
    const p = run(hold, [{ type: 'press', at: 1200 }], a)
    const done = run(hold, [{ type: 'finished', session: 1 }], p.state)
    expect(types(done.effects)).toEqual(['startRecording'])
  })

  it('a hold released before the pipeline drains is forgotten (no phantom recording)', () => {
    const a = busy(hold)
    const p = run(hold, [{ type: 'press', at: 1200 }, { type: 'release', at: 1300 }], a)
    const done = run(hold, [{ type: 'finished', session: 1 }], p.state)
    expect(done.effects).toEqual([])
    expect(done.state.stage).toBe('idle')
  })

  it('key auto-repeat while processing is remembered once', () => {
    const a = busy(hold)
    const p = run(hold, [{ type: 'press', at: 1200 }, { type: 'press', at: 1230 }, { type: 'press', at: 1260 }], a)
    const done = run(hold, [{ type: 'finished', session: 1 }], p.state)
    expect(done.effects.filter((e) => e.type === 'startRecording')).toHaveLength(1)
  })

  it('a late finished event from an older session is ignored', () => {
    const a = busy(hold) // session 1 processing
    const next = run(hold, [{ type: 'finished', session: 1 }, { type: 'press', at: 2000 }], a) // session 2 recording
    expect(next.state.session).toBe(2)
    const stale = run(hold, [{ type: 'finished', session: 1 }], next.state)
    expect(stale.state.stage).toBe('recording')
    expect(stale.effects).toEqual([])
  })

  it('accepted work is never cancelled: Esc during processing does nothing', () => {
    const a = busy(toggle)
    const stopped = run(toggle, [{ type: 'press', at: 1500 }], a)
    const c = run(toggle, [{ type: 'cancel' }], stopped.state)
    expect(c.effects).toEqual([])
    expect(c.state.stage).toBe('processing')
  })
})

describe('failures and edges', () => {
  it('a microphone that fails to start returns to idle', () => {
    const a = run(hold, [{ type: 'press', at: 0 }])
    const b = run(hold, [{ type: 'startFailed', session: 1 }], a.state)
    expect(b.state.stage).toBe('idle')
    // and a new press works
    expect(types(run(hold, [{ type: 'press', at: 100 }], b.state).effects)).toEqual(['startRecording'])
  })

  it('a stale startFailed for an old session is ignored', () => {
    const a = run(hold, [{ type: 'press', at: 0 }])
    const b = run(hold, [{ type: 'startFailed', session: 99 }], a.state)
    expect(b.state.stage).toBe('recording')
  })

  it('session ids increase with every recording', () => {
    let s = initialState
    for (let i = 1; i <= 3; i++) {
      s = run(hold, [...tap(i * 1000, i * 1000 + 500), { type: 'finished', session: i }], s).state
      expect(s.session).toBe(i)
      expect(s.stage).toBe('idle')
    }
  })

  it('release or graceElapsed while idle are harmless', () => {
    const r = run(hold, [{ type: 'release', at: 0 }, { type: 'graceElapsed', at: 40 }, { type: 'cancel' }])
    expect(r.effects).toEqual([])
    expect(r.state.stage).toBe('idle')
  })
})

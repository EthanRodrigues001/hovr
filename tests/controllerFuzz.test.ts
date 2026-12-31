import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, initialState, reduce, uiPhase, type ControllerConfig, type ControllerEvent, type ControllerState } from '../shared/dictation/controller'

let seed = 7
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]
const configs: ControllerConfig[] = [
  { mode: 'hold', holdThresholdMs: 300 },
  { mode: 'toggle', holdThresholdMs: 300 },
  DEFAULT_CONFIG,
  { mode: 'hold-or-tap', holdThresholdMs: 0 }
]

function randomEvent(s: ControllerState, clock: number): ControllerEvent {
  const at = clock + (rnd() < 0.05 ? -50 : 0) // clock occasionally goes backwards
  const session = rnd() < 0.3 ? Math.floor(rnd() * (s.session + 3)) : s.session // sometimes stale / future sessions
  return pick<ControllerEvent>([
    { type: 'press', at },
    { type: 'press', at },
    { type: 'release', at },
    { type: 'release', at },
    { type: 'graceElapsed', at },
    { type: 'cancel' },
    { type: 'startFailed', session },
    { type: 'finished', session }
  ])
}

describe('fuzz: dictation controller invariants', () => {
  it('holds under 20000 random event sequences across every mode', () => {
    for (let run = 0; run < 400; run++) {
      const config = pick(configs)
      let s = initialState
      let clock = 0
      const active = new Set<number>() // recordings that were started and not yet stopped/cancelled
      for (let step = 0; step < 50; step++) {
        clock += Math.floor(rnd() * 400)
        const e = randomEvent(s, clock)
        const r = reduce(s, e, config)
        if ((e.type === 'finished' || e.type === 'startFailed') && e.session !== s.session) {
          expect(r.state, `stale ${e.type} (session ${e.session} vs ${s.session}) must be a no-op`).toEqual(s)
          expect(r.effects).toEqual([])
        }
        if (e.type === 'startFailed' && s.stage === 'recording' && e.session === s.session) active.delete(s.session) // mic never started
        for (const fx of r.effects) {
          if (fx.type === 'startRecording') {
            expect(active.size, `second recording started while one is live (${JSON.stringify(e)})`).toBe(0)
            active.add(fx.session)
          }
          if (fx.type === 'stopRecording' || fx.type === 'cancelRecording') {
            expect(active.has(fx.session), `${fx.type} for a recording that is not live`).toBe(true)
            active.delete(fx.session)
          }
        }
        expect(r.state.session).toBeGreaterThanOrEqual(s.session)
        expect(['idle', 'listening', 'locked', 'processing']).toContain(uiPhase(r.state))
        expect(r.state.stage === 'recording', 'stage=recording iff a recording is live').toBe(active.size === 1)
        if (r.state.stage === 'idle') expect(r.state.remembered).toBeNull()
        s = r.state
      }
      // Liveness: whatever happened, the user can always get back to idle.
      for (const e of [{ type: 'release', at: clock + 1000 }, { type: 'graceElapsed', at: clock + 1100 }, { type: 'cancel' }, { type: 'finished', session: s.session }, { type: 'finished', session: s.session }, { type: 'cancel' }] as ControllerEvent[]) {
        s = reduce(s, e, config).state
      }
      expect(s.stage, `stuck in ${JSON.stringify(s)} (mode ${config.mode})`).toBe('idle')
    }
  })
})

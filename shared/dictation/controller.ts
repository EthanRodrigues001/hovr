/**
 * Dictation controller: one pure state machine for the whole dictation lifecycle.
 *
 * `reduce(state, event) -> { state, effects }`. It never touches Electron, timers or the
 * clock: the caller turns Effects into real actions and feeds real events back in. That
 * keeps every shortcut / cancel / busy-pipeline decision unit-testable.
 *
 * Modes (one machine, they differ only in how a recording ends):
 *  - hold:          every release stops.
 *  - toggle:        releases are ignored, the next press stops.
 *  - hold-or-tap:   a release after a long hold stops; a release after a short tap
 *                   locks the recording on, and the next press stops it.
 *
 * Rules taken from Handy / Hex:
 *  - A press that arrives while the previous clip is still processing is REMEMBERED, never
 *    dropped (otherwise toggle parity desyncs and a recording starts that nobody stops).
 *  - A key-up is deferred by a short grace so key auto-repeat can cancel it.
 *  - Every recording has a session id; late events from an old session are ignored.
 *  - Esc cancels only a locked (toggle / tapped) recording. A held key has no cancel.
 *  - Accepted work is never cancelled by a new recording: processing finishes and pastes
 *    in order (the caller queues jobs; this machine only tracks the one in flight).
 */

export type DictationMode = 'hold' | 'toggle' | 'hold-or-tap'

export type Stage = 'idle' | 'recording' | 'processing'

export interface ControllerConfig {
  mode: DictationMode
  /** hold-or-tap: a hold at least this long counts as a hold, shorter counts as a tap. */
  holdThresholdMs: number
}

export const DEFAULT_CONFIG: ControllerConfig = { mode: 'hold-or-tap', holdThresholdMs: 300 }

/** How long a key-up is deferred so auto-repeat can cancel it. */
export const RELEASE_GRACE_MS = 40

export interface ControllerState {
  stage: Stage
  /** Id of the current (or most recent) recording; 0 before the first. */
  session: number
  /** The recording ends on the next press, not on release. */
  locked: boolean
  /** The trigger key is believed down. */
  keyDown: boolean
  /** When the key went down for the current recording (ms, caller's clock). */
  pressedAt: number
  /** A release was seen and is waiting out RELEASE_GRACE_MS. */
  releasePending: boolean
  /** When that release happened (hold length is measured to here, not to the end of the grace). */
  releasedAt: number
  /** A press that arrived while processing; replayed when the pipeline drains. */
  remembered: null | { at: number }
}

export const initialState: ControllerState = {
  stage: 'idle',
  session: 0,
  locked: false,
  keyDown: false,
  pressedAt: 0,
  releasePending: false,
  releasedAt: 0,
  remembered: null
}

export type ControllerEvent =
  | { type: 'press'; at: number }
  | { type: 'release'; at: number }
  /** The release grace timer fired. */
  | { type: 'graceElapsed'; at: number }
  /** Esc (or the cancel shortcut). */
  | { type: 'cancel' }
  /** The caller must end the recording now (length cap), whatever the key is doing. */
  | { type: 'forceStop' }
  /** The caller must end the recording now (length cap), whatever the key is doing. */
  | { type: 'forceStop' }
  /** The caller could not start the microphone. */
  | { type: 'startFailed'; session: number }
  /** Transcribe + paste for `session` finished (ok or not). */
  | { type: 'finished'; session: number }

export type Effect =
  | { type: 'startRecording'; session: number }
  /** Stop capture (caller adds the release tail), then transcribe and paste. */
  | { type: 'stopRecording'; session: number }
  /** Throw the recording away, nothing is pasted. */
  | { type: 'cancelRecording'; session: number }
  | { type: 'startGraceTimer'; ms: number }
  | { type: 'clearGraceTimer' }

export interface Result {
  state: ControllerState
  effects: Effect[]
}

const out = (state: ControllerState, ...effects: Effect[]): Result => ({ state, effects })

function startRecording(s: ControllerState, at: number, config: ControllerConfig): Result {
  const session = s.session + 1
  return out(
    {
      ...s,
      stage: 'recording',
      session,
      locked: config.mode === 'toggle',
      keyDown: true,
      pressedAt: at,
      releasePending: false,
      remembered: null
    },
    { type: 'startRecording', session }
  )
}

function stopRecording(s: ControllerState): Result {
  return out(
    { ...s, stage: 'processing', locked: false, releasePending: false },
    { type: 'stopRecording', session: s.session }
  )
}

/** Resolve a (graced) release of the trigger key during a recording. */
function resolveRelease(s: ControllerState, config: ControllerConfig): Result {
  const next = { ...s, releasePending: false }
  if (s.locked) return out(next)
  if (config.mode === 'hold') return stopRecording(next)
  // hold-or-tap
  if (s.releasedAt - s.pressedAt >= config.holdThresholdMs) return stopRecording(next)
  return out({ ...next, locked: true })
}

export function reduce(s: ControllerState, e: ControllerEvent, config: ControllerConfig = DEFAULT_CONFIG): Result {
  switch (e.type) {
    case 'press': {
      if (s.stage === 'idle') return startRecording(s, e.at, config)

      if (s.stage === 'processing') {
        // Remember it; replay once the pipeline drains. Repeats of a held key collapse into one.
        if (s.remembered) return out({ ...s, keyDown: true })
        return out({ ...s, keyDown: true, remembered: { at: e.at } })
      }

      // recording
      if (s.releasePending) {
        // Key-up followed by a press inside the grace: that was auto-repeat, not a new press.
        return out({ ...s, releasePending: false, keyDown: true }, { type: 'clearGraceTimer' })
      }
      if (s.keyDown) return out(s) // auto-repeat while held
      // A fresh press during a recording: ends a locked one (toggle / tapped lock).
      if (s.locked) return stopRecording({ ...s, keyDown: true })
      return out({ ...s, keyDown: true })
    }

    case 'release': {
      if (s.stage === 'processing') {
        // Held-and-released while busy: a hold press is forgotten, a toggle press is kept.
        const remembered = config.mode === 'hold' || config.mode === 'hold-or-tap' ? null : s.remembered
        return out({ ...s, keyDown: false, remembered })
      }
      if (s.stage !== 'recording') return out({ ...s, keyDown: false })
      if (!s.keyDown) return out(s)
      if (s.locked) return out({ ...s, keyDown: false })
      return out({ ...s, keyDown: false, releasePending: true, releasedAt: e.at }, { type: 'startGraceTimer', ms: RELEASE_GRACE_MS })
    }

    case 'graceElapsed': {
      if (s.stage !== 'recording' || !s.releasePending) return out(s)
      return resolveRelease(s, config)
    }

    case 'cancel': {
      // Only a locked recording can be cancelled; a held key has no cancel.
      if (s.stage === 'recording' && s.locked) {
        return out(
          { ...s, stage: 'idle', locked: false, releasePending: false },
          { type: 'cancelRecording', session: s.session }
        )
      }
      return out(s)
    }

    case 'forceStop': {
      if (s.stage !== 'recording') return out(s)
      return stopRecording({ ...s, keyDown: false })
    }

    case 'forceStop': {
      if (s.stage !== 'recording') return out(s)
      return stopRecording({ ...s, keyDown: false })
    }

    case 'startFailed': {
      if (e.session !== s.session || s.stage !== 'recording') return out(s)
      return out({ ...s, stage: 'idle', locked: false, releasePending: false, remembered: null }, { type: 'clearGraceTimer' })
    }

    case 'finished': {
      // A late event from an older session must not end the current one.
      if (e.session !== s.session || s.stage !== 'processing') return out(s)
      const idle: ControllerState = { ...s, stage: 'idle' }
      if (s.remembered) {
        // Replay the remembered press. If it was a hold that is no longer down, it is dropped.
        const stillWanted = config.mode === 'toggle' || s.keyDown
        const at = s.remembered.at
        const cleared = { ...idle, remembered: null }
        if (stillWanted) return startRecording(cleared, at, config)
        return out(cleared)
      }
      return out(idle)
    }
  }
}

/** UI state for the notch / pill: what the user should see right now. */
export function uiPhase(s: ControllerState): 'idle' | 'listening' | 'locked' | 'processing' {
  if (s.stage === 'processing') return 'processing'
  if (s.stage === 'recording') return s.locked ? 'locked' : 'listening'
  return 'idle'
}

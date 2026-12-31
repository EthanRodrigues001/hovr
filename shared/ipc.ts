/**
 * Single source of truth for IPC channel names and their payload contracts.
 *
 * The preload bridge is generated from these contracts so the renderer never
 * touches a raw string channel name and the main handler signatures stay in
 * sync with the renderer calls.
 *
 * Convention:
 *   - `Renderer -> Main` calls (invoke/handle) are listed in `InvokeMap`.
 *   - `Main -> Renderer` events (send/on) are listed in `EventMap`.
 */
import type { Settings, UpdateStatus } from './types'
import type { AccountProvider } from './accounts'
import type { HistoryReport } from './history'
import type { UsageState, ProviderId, InstallResult } from './usage'
import type { DictationModelRow, DictationModelProgress, DictationStatus, DeviceChoice, UiEvent } from './dictation/ipcTypes'
import type { Quant } from './dictation/models'

/* ------------------------------------------------------------------ */
/* Renderer -> Main  (ipcMain.handle / ipcRenderer.invoke)            */
/* ------------------------------------------------------------------ */

export interface InvokeMap {
  /** Returns persisted settings + the app version on startup. */
  'state:load': { args: []; result: { settings: Settings; version: string } }

  /** Update a persisted setting. */
  'settings:update': { args: [patch: Partial<Settings>]; result: Settings }

  /** Toggle whether the window is interactive (mouse-ignore). */
  'window:set-interactive': { args: [interactive: boolean]; result: void }

  /** Trigger a download of the already-available update and quit-and-install. */
  'app:install-update': { args: []; result: void }

  /** Where the updater is right now. */
  'update:status': { args: []; result: UpdateStatus }

  /** Look for a new version now. Progress arrives as `app:update-status`. */
  'update:check': { args: []; result: void }

  /** Quit the application process. */
  'app:quit': { args: []; result: void }

  /** A Settings text box gained or lost focus: let the notch window take the keyboard only while it has. */
  'setup:minimise': { args: []; result: void }
  'setup:open': { args: []; result: void }
  'window:text-input': { args: [active: boolean]; result: void }

  /** Latest usage snapshot per provider plus provider statuses. */
  'usage:get': { args: []; result: UsageState }

  /** Run the vendor's installer for a missing CLI, then rescan. */
  'provider:install': { args: [id: ProviderId]; result: InstallResult }
  /** Sign in to one more account; resolves when the browser sign-in ends. */
  'account:add': { args: [provider: AccountProvider, label: string, key?: string]; result: InstallResult }
  'account:cancel': { args: []; result: void }
  /** The terminal command for the waiting sign-in. */
  'account:command': { args: []; result: string }
  'account:update': { args: [id: string, patch: { label?: string; off?: boolean }]; result: void }
  'account:remove': { args: [id: string]; result: void }
  /** Force a refresh of every provider; resolves once all reads settle. */
  'usage:refresh': { args: []; result: UsageState }
  'alerts:test': { args: []; result: boolean }

  /** Recorded used % readings for one limit window since `since` (ms). */
  'usage:samples': { args: [provider: string, windowId: string, since: number]; result: import('./usage').UsageSample[] }

  /** Token + cost history from local session logs, for the last `days` days. */
  'history:get': { args: [days: number]; result: HistoryReport }

  /** Get the list of connected displays. */
  'displays:list': { args: []; result: import('./types').DisplayInfo[] }

  /* ---- dictation (local speech-to-text) ---- */
  /** Catalog models with install state. */
  'dictation:models': { args: []; result: DictationModelRow[] }
  /** Start (or resume) a model download. Resolves when verified; rejects with a readable message. */
  'dictation:model-download': { args: [modelId: string, quant?: Quant]; result: void }
  'dictation:model-cancel': { args: []; result: void }
  'dictation:model-remove': { args: [modelId: string, quant?: Quant]; result: void }
  /** Opens a file picker and copies a .gguf into the models folder. Returns null when cancelled. */
  'dictation:model-import': { args: []; result: string | null }
  'dictation:status': { args: []; result: DictationStatus }
  /** Compute devices the engine can use (GPU/CPU), for the settings device picker. */
  'dictation:devices': { args: []; result: DeviceChoice[] }
  /** Load the speech engine now so the next dictation starts instantly (setup tour). Never rejects. */
  'dictation:warm': { args: []; result: void }
  /** Opens Windows Settings > Privacy > Microphone (the only URI this channel can open). */
  'dictation:open-mic-settings': { args: []; result: void }
}

/* ------------------------------------------------------------------ */
/* Main -> Renderer  (webContents.send / ipcRenderer.on)              */
/* ------------------------------------------------------------------ */

export interface EventMap {
  /** Settings changed (e.g. from the tray menu). */
  'state:settings': [settings: Settings]
  /** Open/close the notch from the main process (shortcut, tray). */
  'window:toggle': [open?: boolean]
  /** Open the notch straight to Settings (tray). */
  'window:open-settings': [tab?: string]
  /** Usage bars or provider statuses changed. */
  'usage:update': [state: UsageState]
  /** A nearly empty limit has reset: the closed notch plays it once. */
  'ui:limit-back': [back: import('./usage').LimitBack]
  /** A coding agent finished or is waiting: the closed notch pops once. */
  'ui:agent-pop': [event: import('./agentState').AgentEvent]
  /** Transient user-facing notice, shown as a toast. */
  'ui:toast': [toast: { id: string; message: string; tone: 'info' | 'error' }]
  /** The updater changed state (checking, downloading, ready, ...). */
  'app:update-status': [status: UpdateStatus]
  /**
   * Streamed by the main-process cursor poll while the cursor is near the notch
   * window (or the notch is open), and once more when it leaves. `x`/`y` are
   * relative to the window's top-left. `forward:true` pointer events are unreliable
   * on Windows transparent windows, which is why this exists.
   */
  'window:cursor': [data: { x: number; y: number; width: number; height: number }]
  /** Download progress for the model manager. */
  'dictation:model-progress': [p: DictationModelProgress]
  /** Engine / dictation state changed (loaded, idle exit, crashed, fell back to CPU). */
  'dictation:status-changed': [s: DictationStatus]
  /** Main asks this window to open the microphone and stream chunks for a dictation session. */
  'dictation:capture-start': [req: { session: number; deviceId: string }]
  'dictation:capture-stop': [req: { session: number }]
  /** Live dictation state for the notch / pill (phase, level, text, result). */
  'dictation:ui': [event: UiEvent]
}

/* ------------------------------------------------------------------ */
/* Keys                                                                */
/* ------------------------------------------------------------------ */

/** Typed keyof helpers so channel names can never drift. */
export const INVOKE_CHANNELS = Object.keys({} as InvokeMap) as (keyof InvokeMap)[]
export const EVENT_CHANNELS = Object.keys({} as EventMap) as (keyof EventMap)[]

export type InvokeChannel = keyof InvokeMap
export type EventChannel = keyof EventMap

/** Argument tuple for an invoke channel. */
export type InvokeArgs<C extends InvokeChannel> = InvokeMap[C]['args']
/** Return type for an invoke channel. */
export type InvokeResult<C extends InvokeChannel> = InvokeMap[C]['result']
/** Argument tuple for an event channel. */
export type EventArgs<C extends EventChannel> = EventMap[C]

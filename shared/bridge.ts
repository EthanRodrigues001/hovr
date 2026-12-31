/**
 * Type definition for the preload bridge API surface.
 *
 * Both the preload (implements) and renderer (consumes) import this so the
 * contract lives in one place. The actual implementation lives in the preload;
 * the renderer only ever sees `window.edge` typed as this interface.
 */
import type { AccountProvider } from './accounts'
import type { Settings, DisplayInfo, UpdateStatus } from './types'
import type { HistoryReport } from './history'
import type { UsageState, ProviderId, InstallResult } from './usage'
import type { DictationModelRow, DictationModelProgress, DictationStatus, DeviceChoice, UiEvent } from './dictation/ipcTypes'
import type { Quant } from './dictation/models'

export interface EdgeApi {
  /* Renderer -> Main */
  loadState: () => Promise<{ settings: Settings; version: string }>
  installUpdate: () => Promise<void>
  getUpdateStatus: () => Promise<UpdateStatus>
  checkForUpdates: () => Promise<void>
  quitApp: () => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<Settings>
  setInteractive: (value: boolean) => Promise<void>
  /** A text box in Settings has (or lost) focus: make the notch window accept the keyboard for that time. */
  setTextInput: (active: boolean) => Promise<void>
  getDisplays: () => Promise<DisplayInfo[]>
  getUsage: () => Promise<UsageState>
  refreshUsage: () => Promise<UsageState>
  installProvider: (id: ProviderId) => Promise<InstallResult>
  addAccount: (provider: AccountProvider, label: string, key?: string) => Promise<InstallResult>
  cancelAccount: () => Promise<void>
  accountCommand: () => Promise<string>
  updateAccount: (id: string, patch: { label?: string; off?: boolean }) => Promise<void>
  removeAccount: (id: string) => Promise<void>
  /** Shows a test notification; false when the system cannot. */
  testAlert: () => Promise<boolean>
  getHistory: (days: number) => Promise<HistoryReport>
  getSamples: (provider: string, windowId: string, since: number) => Promise<import('./usage').UsageSample[]>
  getDictationModels: () => Promise<DictationModelRow[]>
  downloadDictationModel: (modelId: string, quant?: Quant) => Promise<void>
  cancelDictationDownload: () => Promise<void>
  removeDictationModel: (modelId: string, quant?: Quant) => Promise<void>
  importDictationModel: () => Promise<string | null>
  getDictationStatus: () => Promise<DictationStatus>
  getDictationDevices: () => Promise<DeviceChoice[]>
  warmDictation: () => Promise<void>
  openMicrophoneSettings: () => Promise<void>
  /** Opens the voice typing setup window. */
  openSetup: () => Promise<void>
  minimiseSetup: () => Promise<void>

  /* Main -> Renderer. Each returns an unsubscribe function. */
  onUsage: (cb: (state: UsageState) => void) => () => void
  onLimitBack: (cb: (back: import('./usage').LimitBack) => void) => () => void
  onAgentPop: (cb: (event: import('./agentState').AgentEvent) => void) => () => void
  onSettings: (cb: (settings: Settings) => void) => () => void
  onToggle: (cb: (open?: boolean) => void) => () => void
  onOpenSettings: (cb: (tab?: string) => void) => () => void
  onCursor: (cb: (data: { x: number; y: number; width: number; height: number }) => void) => () => void
  onToast: (cb: (toast: { id: string; message: string; tone: 'info' | 'error' }) => void) => () => void
  onUpdateStatus: (cb: (status: UpdateStatus) => void) => () => void
  onDictationProgress: (cb: (p: DictationModelProgress) => void) => () => void
  onDictationStatus: (cb: (s: DictationStatus) => void) => () => void
  onDictationUi: (cb: (e: UiEvent) => void) => () => void
  onCaptureStart: (cb: (req: { session: number; deviceId: string }) => void) => () => void
  onCaptureStop: (cb: (req: { session: number }) => void) => () => void
  sendDictationChunk: (session: number, pcm: Float32Array) => void
  dictationCaptureStopped: (session: number) => void
  dictationCaptureFailed: (session: number, message: string) => void
}

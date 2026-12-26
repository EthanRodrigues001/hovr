/**
 * Preload bridge: the only surface the renderer has onto Electron.
 *
 * Everything is built from the typed contracts in `shared/ipc.ts`, so the
 * renderer gets a fully typed `window.edge` API and never touches a raw channel
 * name. contextIsolation keeps this isolated from page globals; nodeIntegration
 * stays off, so the renderer has no Node access at all.
 */
import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type { EventChannel, EventArgs, InvokeArgs, InvokeChannel, InvokeResult } from '../../shared/ipc'
import type { EdgeApi } from '../../shared/bridge'
import type { Settings } from '../../shared/types'
import { CAPTURE_CHANNELS } from '../../shared/dictation/ipcTypes'

/** Typed invoke wrapper derived from the shared contracts. */
function invoke<C extends InvokeChannel>(channel: C, ...args: InvokeArgs<C>): Promise<InvokeResult<C>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<InvokeResult<C>>
}

/** Typed event subscriber. Returns an unsubscribe function. */
function on<C extends EventChannel>(channel: C, listener: (...args: EventArgs<C>) => void): () => void {
  const wrapped = (_e: IpcRendererEvent, ...args: EventArgs<C>) => listener(...args)
  ipcRenderer.on(channel, wrapped)
  return () => ipcRenderer.off(channel, wrapped)
}

const api: EdgeApi = {
  /* Renderer -> Main */
  loadState: () => invoke('state:load'),
  installUpdate: () => invoke('app:install-update'),
  getUpdateStatus: () => invoke('update:status'),
  checkForUpdates: () => invoke('update:check'),
  quitApp: () => invoke('app:quit'),
  setTextInput: (active: boolean) => invoke('window:text-input', active),
  getDisplays: () => invoke('displays:list'),
  updateSettings: (patch: Partial<Settings>) => invoke('settings:update', patch),
  setInteractive: (value: boolean) => invoke('window:set-interactive', value),
  getUsage: () => invoke('usage:get'),
  refreshUsage: () => invoke('usage:refresh'),
  installProvider: (id) => invoke('provider:install', id),
  addAccount: (provider, label, key) => invoke('account:add', provider, label, key),
  cancelAccount: () => invoke('account:cancel'),
  accountCommand: () => invoke('account:command'),
  updateAccount: (id, patch) => invoke('account:update', id, patch),
  removeAccount: (id) => invoke('account:remove', id),
  testAlert: () => invoke('alerts:test'),
  getHistory: (days: number) => invoke('history:get', days),
  getSamples: (provider, windowId, since) => invoke('usage:samples', provider, windowId, since),
  getDictationModels: () => invoke('dictation:models'),
  downloadDictationModel: (modelId, quant) => invoke('dictation:model-download', modelId, quant),
  cancelDictationDownload: () => invoke('dictation:model-cancel'),
  removeDictationModel: (modelId, quant) => invoke('dictation:model-remove', modelId, quant),
  importDictationModel: () => invoke('dictation:model-import'),
  getDictationStatus: () => invoke('dictation:status'),
  getDictationDevices: () => invoke('dictation:devices'),
  warmDictation: () => invoke('dictation:warm'),
  openMicrophoneSettings: () => invoke('dictation:open-mic-settings'),
  openSetup: () => invoke('setup:open'),
  minimiseSetup: () => invoke('setup:minimise'),

  /* Main -> Renderer */
  onUsage: (cb) => on('usage:update', cb),
  onLimitBack: (cb) => on('ui:limit-back', cb),
  onAgentPop: (cb) => on('ui:agent-pop', cb),
  onSettings: (cb) => on('state:settings', cb),
  onToggle: (cb) => on('window:toggle', cb),
  onOpenSettings: (cb) => on('window:open-settings', cb),
  onCursor: (cb) => on('window:cursor', cb),
  onToast: (cb) => on('ui:toast', cb),
  onUpdateStatus: (cb) => on('app:update-status', cb),
  onDictationProgress: (cb) => on('dictation:model-progress', cb),
  onDictationStatus: (cb) => on('dictation:status-changed', cb),
  onDictationUi: (cb) => on('dictation:ui', cb),
  onCaptureStart: (cb) => on('dictation:capture-start', cb),
  onCaptureStop: (cb) => on('dictation:capture-stop', cb),
  sendDictationChunk: (session, pcm) => ipcRenderer.send(CAPTURE_CHANNELS.chunk, session, pcm),
  dictationCaptureStopped: (session) => ipcRenderer.send(CAPTURE_CHANNELS.stopped, session),
  dictationCaptureFailed: (session, message) => ipcRenderer.send(CAPTURE_CHANNELS.failed, session, message)
}

contextBridge.exposeInMainWorld('edge', api)

/**
 * Dictation service: the one place in the main process that owns the speech engine supervisor and the
 * model manager, and keeps them in line with the user's settings.
 *
 * With dictation off nothing here starts a process or a timer. The engine is only spawned the first time
 * it is needed (a device probe from Settings, or a dictation).
 */
import { rebuildTrayMenu, setTrayDictationDot } from '../tray'
import { basename } from 'node:path'
import { app, dialog, globalShortcut, ipcMain, net } from 'electron'
import type { DeviceInfo } from '../../../shared/dictation/engineProtocol'
import type {
  DeviceChoice,
  DictationModelProgress,
  DictationModelRow,
  DictationStatus
} from '../../../shared/dictation/ipcTypes'
import { catalog, findModel, recommendedQuant, resolveTarget, type Quant } from '../../../shared/dictation/models'
import type { DictationSettings } from '../../../shared/dictation/settings'
import { loadSettings } from '../../store/settings'
import { EngineSupervisor, type EngineEvent } from '../engine/supervisor'
import { spawnEngineWorker } from '../engine/spawn'
import { DownloadError, type FetchFn } from '../models/downloader'
import { defaultModelsDir, importModel, installState, listImported, ModelManager } from '../models/store'
import { pushState } from '../state'
import { destroy as destroyPill, pillOnUi } from './pillWindow'
import { CAPTURE_CHANNELS, type UiEvent } from '../../../shared/dictation/ipcTypes'
import { DictationSession } from './session'
import { PasteService } from './paste'
import { isEnglishOnly, processTranscript } from '../../../shared/dictation/postprocess'
import * as win from './winclip'
import { ChordTracker, acceleratorToVks, createWindowsKeyReader } from './keys'

let manager: ModelManager | null = null
let supervisor: EngineSupervisor | null = null
let probing: Promise<DeviceInfo[]> | null = null
let gpu: boolean | null = null // null until a probe has answered
let problem: string | null = null

const dir = (): string => defaultModelsDir()
const settings = (): DictationSettings => loadSettings().dictation

function mgr(): ModelManager {
  if (manager) return manager
  manager = new ModelManager(
    dir(),
    {
      progress: (modelId, quant, p) =>
        pushState.dictationProgress({
          modelId,
          quant,
          received: p.received,
          total: p.total,
          rate: p.rate,
          resumedFrom: p.resumedFrom,
          phase: p.received >= p.total ? 'verifying' : 'downloading'
        }),
      done: (modelId, quant) => {
        pushState.dictationProgress({ modelId, quant, received: 1, total: 1, rate: null, resumedFrom: 0, phase: 'done' })
        void applySettings()
      },
      failed: (modelId, quant, e) => {
        const cancelled = e instanceof DownloadError && e.kind === 'cancelled'
        pushState.dictationProgress({
          modelId,
          quant,
          received: 0,
          total: 0,
          rate: null,
          resumedFrom: 0,
          phase: cancelled ? 'cancelled' : 'failed',
          error: cancelled ? undefined : e.message
        })
      }
    },
    // Electron's net.fetch follows the system proxy and certificate store.
    { fetchFn: ((url, init) => net.fetch(url, init)) as FetchFn }
  )
  return manager
}

function engine(): EngineSupervisor {
  if (supervisor) return supervisor
  const d = settings()
  supervisor = new EngineSupervisor({
    spawn: spawnEngineWorker,
    idleMs: d.idleUnloadMinutes * 60_000
  })
  supervisor.onEvent((e) => onEngineEvent(e))
  return supervisor
}

function onEngineEvent(e: EngineEvent): void {
  if (e.type === 'crashed') problem = 'The speech engine stopped unexpectedly. It will use the CPU from now on.'
  else if (e.type === 'fallback-cpu') problem = 'The graphics card could not run the speech model, so the CPU is used instead.'
  else if (e.type === 'log' && e.level === 'error') console.warn('[engine]', e.message)
  pushState.dictationStatus(status())
}

/** Make the engine match the settings. Cheap when nothing changed; never starts the worker by itself. */
/**
 * Where the chosen model's file is, or null when it is not installed. Imported models are found by name. With quant
 * 'auto' any installed file of the model will do (the download picks Q8_0 or Q4_K_M by GPU, which may differ from the
 * default), the larger one first.
 */
async function installedPath(modelId: string, quant: string): Promise<string | null> {
  if (modelId.startsWith('custom:')) return (await listImported(dir())).find((m) => m.id === modelId)?.path ?? null
  const order: Quant[] = quant === 'auto' ? ['Q8_0', 'Q5_K_M', 'Q4_K_M'] : [quant as Quant]
  for (const q of order) {
    const target = resolveTarget(modelId, q)
    if (!target || target.quant !== q) continue
    const state = await installState(dir(), target)
    if (state.state === 'installed') return state.path
  }
  return null
}

let applying: Promise<void> | null = null
export function applySettings(): Promise<void> {
  const p = applyNow().finally(() => {
    if (applying === p) applying = null
  })
  applying = p
  return p
}

async function applyNow(): Promise<void> {
  const d = settings()
  if (!d.showPill || !d.enabled) destroyPill() // no pill wanted: free its window now
  if (!supervisor && !d.enabled) return
  const sup = engine()
  sup.setIdleMs(d.idleUnloadMinutes * 60_000)
  if (!d.enabled) {
    sup.shutdown()
    syncInput()
    pushState.dictationStatus(status())
    return
  }
  const devModel = !app.isPackaged ? process.env.HOVR_MODEL_PATH : undefined
  const modelPath = devModel ?? (await installedPath(d.modelId, d.quant))
  if (modelPath) sup.configure({ modelPath, backend: d.backend })
  syncInput()
  pushState.dictationStatus(status())
}

/**
 * Load the engine now, so the first dictation after setup is not a cold start (the first GPU start builds shaders and
 * can take 25 s or more). Does nothing while dictation is off. The engine still exits after the idle time, so this costs
 * memory only briefly. Never throws.
 */
export async function warm(): Promise<void> {
  try {
    await applying
    if (!settings().enabled) return
    await engine().ensureReady()
  } catch {
    /* a missing model or a failed start shows up in status().problem when it matters */
  }
}

export function status(): DictationStatus {
  const sup = supervisor
  return {
    enabled: settings().enabled,
    engineRunning: sup?.running ?? false,
    device: sup?.info?.device ?? null,
    modelId: settings().modelId,
    forcedCpu: sup?.isForcedCpu ?? false,
    problem
  }
}

/** One probe shared by every caller. A failed one is kept for a minute, so it is not repeated on every call. */
function probeDevices(): Promise<DeviceInfo[]> {
  if (probing) return probing
  probing = engine().devices()
  probing.then(
    (d) => (gpu = d.some((x) => x.kind === 'gpu')),
    () => {
      gpu = false // unknown: assume CPU-only, which picks the smaller model
      setTimeout(() => (probing = null), 60_000)
    }
  )
  return probing
}

export async function listDevices(): Promise<DeviceChoice[]> {
  const devices = await probeDevices()
  const out: DeviceChoice[] = [{ id: 'auto', label: 'Automatic (best available)', kind: 'gpu' }]
  for (const d of devices) out.push({ id: d.id, label: d.description || d.name, kind: d.kind })
  return out
}

/** The list does not wait for the probe: until it answers, sizes are shown for a GPU. downloadModel() does wait. */
export async function listModels(): Promise<DictationModelRow[]> {
  void probeDevices()
  const entries = await mgr().list()
  const rows: DictationModelRow[] = catalog.models.map((m) => ({
    id: m.id,
    name: m.name,
    description: m.description,
    license: m.license,
    languages: m.languages,
    streaming: m.capabilities.streaming,
    recommendedQuant: recommendedQuant(m, gpu ?? true),
    quants: entries
      .filter((e) => e.modelId === m.id)
      .map((e) => ({
        quant: e.quant,
        size: e.size,
        install: e.install.state,
        received: e.install.state === 'partial' ? e.install.received : 0
      }))
  }))
  for (const imp of await listImported(dir())) {
    rows.push({
      id: imp.id,
      name: imp.id.replace(/^custom:/, ''),
      description: 'Imported model',
      license: 'unknown',
      languages: [],
      streaming: false,
      recommendedQuant: 'Q8_0',
      custom: true,
      quants: [{ quant: 'Q8_0', size: imp.size, install: 'installed', received: 0 }]
    })
  }
  // Dev runs load the model straight from a file (HOVR_MODEL_PATH); show it as installed and in use.
  const devFile = !app.isPackaged ? process.env.HOVR_MODEL_PATH : undefined
  if (devFile) {
    const row = rows.find((r) => r.id === settings().modelId)
    if (row) {
      row.devFile = basename(devFile)
      const q = row.quants.find((x) => devFile.includes(x.quant)) ?? row.quants.find((x) => x.quant === row.recommendedQuant)
      if (q) q.install = 'installed'
      else row.quants.push({ quant: row.recommendedQuant, size: 0, install: 'installed', received: 0 })
    }
  }
  return rows
}

export async function downloadModel(modelId: string, quant?: Quant): Promise<void> {
  problem = null
  const model = quant ? undefined : findModel(modelId)
  // The file is chosen here, on the real answer, never on the list's guess. A failed probe means CPU.
  if (model) quant = recommendedQuant(model, await probeDevices().then((d) => d.some((x) => x.kind === 'gpu'), () => false))
  await mgr().download(modelId, quant)
}

export function cancelDownload(): void {
  mgr().cancel()
}

export async function removeModelFiles(modelId: string, quant?: Quant): Promise<void> {
  await mgr().remove(modelId, quant)
  await applySettings()
}

export async function importModelDialog(): Promise<string | null> {
  const r = await dialog.showOpenDialog({
    title: 'Import a speech model',
    properties: ['openFile'],
    filters: [{ name: 'GGUF model', extensions: ['gguf'] }]
  })
  if (r.canceled || r.filePaths.length === 0) return null
  const m = await importModel(dir(), r.filePaths[0])
  return m.id
}

export function shutdown(): void {
  destroyPill()
  void pasteSvc?.flushPendingRestore()
  chord?.stop()
  if (registeredShortcut) globalShortcut.unregister(registeredShortcut)
  setEscape(false)
  session?.dispose()
  manager?.cancel()
  supervisor?.shutdown()
}

export type { DictationModelProgress }

// ---- dictation session, microphone and hotkey ---------------------------------------------------------

let session: DictationSession | null = null
let chord: ChordTracker | null = null
let registeredShortcut: string | null = null
let escapeRegistered = false
let captureIpcReady = false

/** The last finished dictation text (for tests and a future Paste Last). */
let lastResult: string | null = null
export const lastDictationText = (): string | null => lastResult

let pasteSvc: PasteService<win.Snapshot> | null = null
let keyReader: ((vk: number) => boolean) | null = null
let hotkeyVks: number[] = []

function pasteService(): PasteService<win.Snapshot> {
  if (pasteSvc) return pasteSvc
  pasteSvc = new PasteService<win.Snapshot>({
    snapshot: () => win.snapshotClipboard(),
    setText: (t, keep) => win.setClipboardText(t, keep),
    restore: (s) => win.restoreClipboard(s),
    sequence: () => win.clipboardSequence(),
    sendCtrlV: win.sendCtrlV,
    sendCtrlShiftV: win.sendCtrlShiftV,
    sendEnter: win.sendEnter,
    foreground: () => {
      try {
        return win.foregroundProcessName()
      } catch {
        return null
      }
    },
    hotkeyDown: () => (keyReader ? hotkeyVks.some((vk) => keyReader?.(vk)) : false),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now()
  })
  return pasteSvc
}

function getSession(): DictationSession {
  if (session) return session
  const sup = engine()
  session = new DictationSession({
    engine: {
      ensureReady: async () => {
        // A settings change (or app start) may still be checking the model file: wait for it instead of failing.
        if (applying) await applying.catch(() => undefined)
        let info
        try {
          info = await sup.ensureReady()
        } catch (e) {
          if ((e as { kind?: string }).kind !== 'no-model') throw e
          await applySettings().catch(() => undefined)
          info = await sup.ensureReady()
        }
        return { streaming: info.streaming }
      },
      beginStream: (id) => sup.beginStream(id),
      feed: (id, pcm) => sup.feed(id, pcm),
      endStream: (id) => sup.endStream(id),
      cancelStream: (id) => sup.cancelStream(id),
      transcribe: (pcm) => sup.transcribe(pcm),
      onText: (cb) => sup.onText(cb)
    },
    capture: {
      start: (id, deviceId) => pushState.captureStart({ session: id, deviceId }),
      stop: (id) => pushState.captureStop({ session: id })
    },
    paste: async (text) => {
      lastResult = text // keep it even if the paste fails: the tray can still copy it
      const d = settings()
      const r = await pasteService().paste(text, { method: d.pasteMethod, restoreClipboard: d.restoreClipboard, keepInHistory: d.keepInHistory, autoSubmit: d.autoSubmit })
      if (r.note) console.warn('[dictation]', r.note)
    },
    postProcess: (text) => {
      const d = settings()
      const languages = findModel(d.modelId)?.languages ?? []
      return processTranscript(text, { vocabulary: d.vocabulary, removeFillers: d.removeFillers, english: isEnglishOnly(languages) })
    },
    ui: onUi,
    settings,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    log: (m) => console.warn('[dictation]', m)
  })
  return session
}

function onUi(e: UiEvent): void {
  if (process.env.HOVR_DICTATION_SELFTEST && e.type !== 'level') console.log('[ui]', JSON.stringify(e))
  pushState.dictationUi(e)
  pillOnUi(e)
  if (e.type === 'phase') {
    setTrayDictationDot(e.phase === 'starting' || e.phase === 'listening' || e.phase === 'locked' ? 'listening' : e.phase === 'processing' ? 'processing' : null)
    // Esc is only claimed while a locked (toggle / tapped) recording is running, so no other app loses it.
    setEscape(e.phase === 'locked')
    if (e.phase === 'error' && e.message) problem = e.message
  }
  if (e.type === 'result') {
    lastResult = e.text
    rebuildTrayMenu() // shows "Copy last dictation"
  }
}

function setEscape(on: boolean): void {
  if (on === escapeRegistered) return
  if (on) escapeRegistered = globalShortcut.register('Escape', () => session?.cancel())
  else {
    globalShortcut.unregister('Escape')
    escapeRegistered = false
  }
}

/** (Re)register the dictation hotkey to match the settings; unregister everything when disabled. */
function syncInput(): void {
  const d = settings()
  const want = d.enabled ? d.shortcut : null
  if (want === registeredShortcut) return
  if (registeredShortcut) {
    globalShortcut.unregister(registeredShortcut)
    chord?.stop()
    registeredShortcut = null
  }
  if (!want) {
    setEscape(false)
    return
  }
  const vks = acceleratorToVks(want)
  if (!vks) return
  const isDown = createWindowsKeyReader()
  keyReader = isDown
  hotkeyVks = vks
  const s = getSession()
  chord = new ChordTracker({
    vks,
    isDown,
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
    onPress: () => s.press(),
    onRelease: () => s.release()
  })
  const ok = globalShortcut.register(want, () => chord?.trigger())
  if (ok) registeredShortcut = want
  else problem = `The shortcut ${want} is already used by another app. Pick a different one in Settings.`
}

/** Microphone chunks and capture results coming back from the notch window. */
export function registerCaptureIpc(): void {
  if (captureIpcReady) return
  captureIpcReady = true
  ipcMain.on(CAPTURE_CHANNELS.chunk, (_e, id: number, pcm: Float32Array) => {
    if (typeof id === 'number' && pcm instanceof Float32Array) session?.onChunk(id, pcm)
  })
  ipcMain.on(CAPTURE_CHANNELS.stopped, (_e, id: number) => session?.onCaptureStopped(Number(id)))
  ipcMain.on(CAPTURE_CHANNELS.failed, (_e, id: number, message: string) => session?.onCaptureFailed(Number(id), String(message)))
}

/** Dev/test hook: drive a dictation without the keyboard. Used by the self-test only. */
export function debugSession(): DictationSession {
  return getSession()
}

/**
 * Dictation service: the one place in the main process that owns the speech engine supervisor and the
 * model manager, and keeps them in line with the user's settings.
 *
 * With dictation off nothing here starts a process or a timer. The engine is only spawned the first time
 * it is needed (a device probe from Settings, or a dictation).
 */
import { dialog, net } from 'electron'
import type { DeviceInfo } from '../../../shared/dictation/engineProtocol'
import type {
  DeviceChoice,
  DictationModelProgress,
  DictationModelRow,
  DictationStatus
} from '../../../shared/dictation/ipcTypes'
import { catalog, recommendedQuant, resolveTarget, type Quant } from '../../../shared/dictation/models'
import type { DictationSettings } from '../../../shared/dictation/settings'
import { loadSettings, saveSettings } from '../../store/settings'
import { EngineSupervisor, type EngineEvent } from '../engine/supervisor'
import { spawnEngineWorker } from '../engine/spawn'
import { DownloadError, type FetchFn } from '../models/downloader'
import { defaultModelsDir, importModel, installState, listImported, ModelManager } from '../models/store'
import { pushState } from '../state'

let manager: ModelManager | null = null
let supervisor: EngineSupervisor | null = null
let devices: DeviceInfo[] | null = null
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
    idleMs: d.idleUnloadMinutes * 60_000,
    forceCpu: d.forceCpu,
    onForceCpuChange: (forced) => {
      saveSettings({ dictation: { ...settings(), forceCpu: forced } })
      pushState.settings(loadSettings())
    }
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
export async function applySettings(): Promise<void> {
  const d = settings()
  if (!supervisor && !d.enabled) return
  const sup = engine()
  sup.setIdleMs(d.idleUnloadMinutes * 60_000)
  if (!d.enabled) {
    sup.shutdown()
    pushState.dictationStatus(status())
    return
  }
  const target = resolveTarget(d.modelId, d.quant === 'auto' ? undefined : d.quant)
  if (!target) return
  const state = await installState(dir(), target)
  if (state.state === 'installed') {
    sup.configure({ modelPath: state.path, backend: d.forceCpu ? 'cpu' : d.backend })
  }
  pushState.dictationStatus(status())
}

export function status(): DictationStatus {
  const sup = supervisor
  return {
    enabled: settings().enabled,
    engineRunning: sup?.running ?? false,
    device: sup?.info?.device ?? null,
    modelId: settings().modelId,
    forcedCpu: sup?.isForcedCpu ?? settings().forceCpu,
    problem
  }
}

export async function listDevices(): Promise<DeviceChoice[]> {
  if (!devices) devices = await engine().devices()
  const out: DeviceChoice[] = [{ id: 'auto', label: 'Automatic (best available)', kind: 'gpu' }]
  for (const d of devices) out.push({ id: d.id, label: d.description || d.name, kind: d.kind })
  return out
}

async function hasGpu(): Promise<boolean> {
  try {
    if (!devices) devices = await engine().devices()
    return devices.some((d) => d.kind === 'gpu')
  } catch {
    return false // unknown: assume CPU-only, which picks the smaller model
  }
}

export async function listModels(): Promise<DictationModelRow[]> {
  const gpu = await hasGpu()
  const entries = await mgr().list()
  const rows: DictationModelRow[] = catalog.models.map((m) => ({
    id: m.id,
    name: m.name,
    description: m.description,
    license: m.license,
    languages: m.languages,
    streaming: m.capabilities.streaming,
    recommendedQuant: recommendedQuant(m, gpu),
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
  return rows
}

export async function downloadModel(modelId: string, quant?: Quant): Promise<void> {
  problem = null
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
  manager?.cancel()
  supervisor?.shutdown()
}

export type { DictationModelProgress }

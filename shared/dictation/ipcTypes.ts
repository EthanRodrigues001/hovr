/** Payload types for the dictation IPC channels (shared by main, preload and renderer). */
import type { Quant } from './models'

export type ModelInstall = 'missing' | 'partial' | 'installed'

export interface DictationModelRow {
  id: string
  name: string
  description: string
  license: string
  languages: string[]
  streaming: boolean
  quants: Array<{
    quant: Quant
    size: number
    install: ModelInstall
    /** Bytes already downloaded when install === 'partial'. */
    received: number
  }>
  /** Quant the app would pick on this machine (GPU: Q8_0, CPU: Q4_K_M). */
  recommendedQuant: Quant
  /** Imported GGUF files appear as extra rows with this set. */
  custom?: boolean
  /** Dev builds only: the model is loaded straight from this file name. */
  devFile?: string
}

export interface DictationModelProgress {
  modelId: string
  quant: Quant
  received: number
  total: number
  /** Bytes per second, null until measurable. */
  rate: number | null
  resumedFrom: number
  /** 'downloading' while bytes flow; 'verifying' after the last byte; 'done'/'failed' end it. */
  phase: 'downloading' | 'verifying' | 'done' | 'failed' | 'cancelled'
  error?: string
}

export interface DeviceChoice {
  /** 'auto' or a stable device id. */
  id: string
  label: string
  kind: 'gpu' | 'igpu' | 'cpu'
}

export interface DictationStatus {
  enabled: boolean
  /** Engine process is alive. */
  engineRunning: boolean
  /** Device the model runs on, when loaded (e.g. "NVIDIA RTX A2000 Laptop GPU"). */
  device: string | null
  modelId: string | null
  /** The app fell back to CPU after a GPU failure and will stay there until cleared. */
  forcedCpu: boolean
  /** Last problem to show in settings, if any. */
  problem: string | null
}

/** Renderer -> main one-way messages (ipcRenderer.send / ipcMain.on) used by microphone capture. */
export const CAPTURE_CHANNELS = {
  chunk: 'dictation:pcm',
  stopped: 'dictation:capture-stopped',
  failed: 'dictation:capture-failed'
} as const

export type UiPhase = 'idle' | 'starting' | 'listening' | 'locked' | 'processing' | 'no-speech' | 'muted' | 'error'

export type UiEvent =
  | { type: 'phase'; phase: UiPhase; session: number; message?: string }
  | { type: 'level'; session: number; level: number }
  | { type: 'text'; session: number; final: string; tentative: string }
  | { type: 'result'; session: number; text: string }

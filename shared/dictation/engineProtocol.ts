/**
 * Messages between the main process (EngineSupervisor) and the engine worker
 * (an Electron utilityProcess running transcribe-cpp). Plain structured-clone data only.
 */

export type EngineBackend = 'auto' | 'cpu' | 'vulkan'

export interface LoadSpec {
  modelPath: string
  /** 'auto' picks the best device; an explicit backend never falls back inside the engine. */
  backend: EngineBackend
}

export interface LoadedInfo {
  /** e.g. "Vulkan0" or "CPU". */
  backend: string
  device: string
  streaming: boolean
  loadMs: number
}

export interface DeviceInfo {
  /** Stable id (PCI bus id) when the backend reports one, else the name. */
  id: string
  name: string
  description: string
  kind: 'gpu' | 'igpu' | 'cpu'
  /** Free device memory in bytes, 0 when unreported. */
  memoryFree: number
}

export type ToWorker =
  | { id: number; type: 'devices' }
  | { id: number; type: 'load'; spec: LoadSpec }
  | { id: number; type: 'transcribe'; pcm: Float32Array }
  | { id: number; type: 'streamBegin'; session: number }
  /** Fire and forget; ordered with the other messages. */
  | { type: 'feed'; session: number; pcm: Float32Array }
  | { id: number; type: 'streamEnd'; session: number }
  | { type: 'streamCancel'; session: number }

export type ToMain =
  | { id: number; ok: true; result?: unknown }
  | { id: number; ok: false; error: { name: string; message: string } }
  /** Latest raw hypothesis of the live stream. */
  | { type: 'text'; session: number; full: string }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string }
  | { type: 'streamError'; session: number; error: { name: string; message: string } }

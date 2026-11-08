/** Creates the real engine worker: an Electron utilityProcess running electron/engine/worker.ts. */
import { app, utilityProcess } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ToMain, ToWorker } from '../../../shared/dictation/engineProtocol'
import type { WorkerHandle } from './supervisor'

const LIB_DIR = 'node_modules/@transcribe-cpp/win32-x64-cpu-vulkan'

/**
 * In a packaged app the native library sits in app.asar.unpacked, but the package resolves it
 * through app.asar where the OS loader cannot read it (spike round 2). Point it at the real file.
 */
function libraryEnv(): Record<string, string> {
  if (!app.isPackaged) return {}
  const dll = join(process.resourcesPath, 'app.asar.unpacked', LIB_DIR, 'transcribe.dll')
  return existsSync(dll) ? { TRANSCRIBE_LIBRARY: dll } : {}
}

export function spawnEngineWorker(): WorkerHandle {
  const entry = join(__dirname, 'engine.js')
  const child = utilityProcess.fork(entry, [], {
    serviceName: 'hovr-engine',
    stdio: 'ignore',
    env: { ...process.env, ...libraryEnv() }
  })
  return {
    post: (msg: ToWorker) => child.postMessage(msg),
    kill: () => {
      child.kill()
    },
    onMessage: (cb) => child.on('message', (m: ToMain) => cb(m)),
    onExit: (cb) => child.on('exit', (code) => cb(code))
  }
}

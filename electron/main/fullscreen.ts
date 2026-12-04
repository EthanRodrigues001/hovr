/**
 * Fullscreen Game & Presentation Detection Module.
 *
 * Detects when a Direct3D fullscreen game, full-screen video, or presentation
 * is active in the foreground using Windows API `SHQueryUserNotificationState`.
 *
 * Polls every second so edge hover polling (`startCursorPoll`) reads a cached
 * boolean with 0ms performance overhead.
 */
import { createRequire } from 'node:module'

let isFullscreenActiveCache = false
let checkTimer: ReturnType<typeof setInterval> | null = null
let onFullscreenDetectedFn: (() => void) | null = null
let query: ((state: number[]) => number) | null = null

export function registerFullscreenActiveListener(fn: () => void): void {
  onFullscreenDetectedFn = fn
}

export function isFullscreenAppActive(): boolean {
  return isFullscreenActiveCache
}

export function triggerFullscreenCheck(): void {
  if (process.platform !== 'win32') return
  try {
    if (!query) {
      const koffi = createRequire(import.meta.url)('koffi') as typeof import('koffi')
      query = koffi.load('shell32.dll').func('int __stdcall SHQueryUserNotificationState(_Out_ int *state)') as unknown as typeof query
    }
    const out = [0]
    if (query!(out) !== 0) return
    // Windows Notification States:
    // 2 = QUNS_BUSY (Fullscreen app / presentation mode)
    // 3 = QUNS_RUNNING_D3D_FULL_SCREEN (Direct3D Fullscreen Game)
    // 4 = QUNS_PRESENTATION_MODE (PowerPoint / Keynote Presentation)
    // 5 = QUNS_ACCEPTS_NOTIFICATIONS (Normal Desktop)
    isFullscreenActiveCache = out[0] >= 2 && out[0] <= 4
    if (isFullscreenActiveCache) onFullscreenDetectedFn?.()
  } catch {
    /* detection is a nicety: keep the last reading */
  }
}

export function startFullscreenMonitor(): void {
  if (process.platform !== 'win32') return
  if (checkTimer !== null) return

  triggerFullscreenCheck()
  checkTimer = setInterval(triggerFullscreenCheck, 1000)
}

export function stopFullscreenMonitor(): void {
  if (checkTimer !== null) {
    clearInterval(checkTimer)
    checkTimer = null
  }
  isFullscreenActiveCache = false
}

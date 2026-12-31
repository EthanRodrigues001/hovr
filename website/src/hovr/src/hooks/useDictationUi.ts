import { useEffect } from 'react'
import { edge } from '../lib/edge'
import { bus, type NotchMode } from '../dictation/ui/levelBus'
import { useStore } from '../store/appStore'

const DONE_MS = 1100
const FAILED_MS = 1500

/** Turns the main process' dictation:ui events into the notch mode (store) and the live level (bus). */
export function useDictationUi(): void {
  useEffect(() => {
    let hold: number | undefined
    const set = (mode: NotchMode): void => {
      bus.mode = mode
      useStore.getState().setDictMode(mode)
    }
    const flash = (mode: 'done' | 'failed', ms: number): void => {
      window.clearTimeout(hold)
      set(mode)
      hold = window.setTimeout(() => set('off'), ms)
    }
    const off = edge.onDictationUi((e) => {
      if (e.type === 'level') {
        bus.target = Math.min(1, Math.max(0, e.level))
        return
      }
      if (e.type === 'result') {
        flash('done', DONE_MS)
        return
      }
      if (e.type !== 'phase') return
      bus.phase = e.phase
      switch (e.phase) {
        case 'starting':
        case 'listening':
        case 'locked':
          window.clearTimeout(hold)
          set('recording')
          break
        case 'processing':
          window.clearTimeout(hold)
          set('transcribing')
          break
        case 'error':
          flash('failed', FAILED_MS)
          break
        case 'idle':
          // A just-finished result keeps its short "done" flash; anything else closes at once.
          if (bus.mode === 'recording' || bus.mode === 'transcribing') set('off')
          break
        default:
          set('off') // no-speech / muted: the pill explains these
      }
      if (e.phase === 'idle' || e.phase === 'starting') {
        bus.target = 0
        bus.level = 0
      }
    })
    return () => {
      off()
      window.clearTimeout(hold)
    }
  }, [])
}

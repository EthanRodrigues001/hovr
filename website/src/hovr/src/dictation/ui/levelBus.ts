/**
 * Live dictation display state shared between React and the canvas loops.
 * The microphone level changes ~10x a second; keeping it here (not in React state) means no re-render per update.
 */
import type { UiPhase } from '../../../shared/dictation/ipcTypes'

export type NotchMode = 'off' | 'recording' | 'transcribing' | 'done' | 'failed'

export interface DictBus {
  /** Smoothed 0..1 level the animations read each frame. */
  level: number
  /** Latest raw level from the engine. */
  target: number
  phase: UiPhase
  mode: NotchMode
}

export const bus: DictBus = { level: 0, target: 0, phase: 'idle', mode: 'off' }

/** Ease the displayed level toward the target (fast attack, slower release) once per frame. */
export function stepLevel(dt: number): number {
  const k = bus.target > bus.level ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 7)
  bus.level += (bus.target - bus.level) * k
  return bus.level
}

import type { Accent } from '../../../shared/dictation/settings'

export const ACCENT_HEX: Record<Accent, string> = {
  ice: '#8ab4ff',
  mint: '#6ee7b7',
  amber: '#ffb454',
  violet: '#b79cff',
  rose: '#ff8fb1',
  mono: '#d9d9d9'
}

export const STATE_HEX = { transcribing: '#8ab4ff', done: '#6ee7a0', failed: '#ff7a7a', warn: '#ffa94d', cancelled: '#9ca3af' } as const

export type RGB = [number, number, number]

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mix toward white by t (0..1). The light core of lightning is the accent lightened ~60%, not pure white. */
export function lighten(c: RGB, t: number): RGB {
  return [c[0] + (255 - c[0]) * t, c[1] + (255 - c[1]) * t, c[2] + (255 - c[2]) * t]
}

export const rgba = (c: RGB, a: number): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

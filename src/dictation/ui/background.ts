/**
 * Dither backgrounds that grow from the top-left corner of the notch (or pill): Contours, Contours fine, Ripples.
 * A field (0..1) is computed per 1 px cell and thresholded by an ordered-dither tile, so the result is 1-bit and no borders are drawn.
 */
import type { Background, DitherMethod } from '../../../shared/dictation/settings'
import { lit, tileFor } from './dither'
import type { RGB } from './palette'

interface Ring {
  born: number
  strength: number
}

export interface BackgroundDrawer {
  draw(ctx: CanvasRenderingContext2D, o: { w: number; h: number; t: number; level: number; color: RGB; intensity: number; dither: DitherMethod; kind: Background }): void
  reset(): void
}

/** The pattern lives in the top-left corner and fades out by this many pixels. */
const REACH = 105
const frac = (x: number): number => x - Math.floor(x)

/** Cheap smooth terrain from a few sines (no noise library). */
function terrain(x: number, y: number, t: number, level: number): number {
  return (
    Math.sin(x * 0.045 + t * 0.35 + Math.sin(y * 0.08 + t * 0.2) * 1.4) * 0.5 +
    Math.sin(y * 0.11 - t * 0.3 + x * 0.02) * 0.35 +
    Math.sin((x + y) * 0.03 + t * 0.15 + level * 2) * 0.25
  )
}

export function createBackground(): BackgroundDrawer {
  let img: ImageData | null = null
  let rings: Ring[] = []
  let lastPeak = -10
  let lastDrip = 0
  let prevLevel = 0

  function fireRing(t: number, strength: number): void {
    rings.push({ born: t, strength })
    if (rings.length > 14) rings.shift()
  }

  return {
    reset() {
      rings = []
      lastPeak = -10
      lastDrip = 0
      prevLevel = 0
    },
    draw(ctx, o) {
      const { w, h, t, level, color, intensity, dither, kind } = o
      if (kind === 'none' || intensity <= 0) {
        ctx.clearRect(0, 0, w, h)
        return
      }
      if (!img || img.width !== w || img.height !== h) img = ctx.createImageData(w, h)
      const px = img.data
      px.fill(0)
      const tile = tileFor(dither)
            const lines = kind === 'contoursFine' ? 9 : 5

      if (kind === 'ripples') {
        // A ring on each voice peak, and a steady drip so it never looks dead.
        if (level > 0.28 && prevLevel <= 0.28 && t - lastPeak > 0.12) {
          lastPeak = t
          fireRing(t, 0.7 + level * 0.6)
        }
        if (t - lastDrip > 0.9) {
          lastDrip = t
          fireRing(t, 0.8)
        }
        prevLevel = level
        rings = rings.filter((r) => t - r.born < 3)
      }

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.min(1, Math.hypot(x, y) / REACH) // 0 at the corner, 1 at the edge of the pattern
          let v = 0
          if (kind === 'ripples') {
            const dist = Math.hypot(x, y)
            for (const r of rings) {
              const age = t - r.born
              const radius = age * 85
              const fade = (1 - age / 3) * r.strength
              // main ring plus two echoes behind it
              for (let e = 0; e < 3; e++) {
                const off = Math.abs(dist - (radius - e * 9))
                if (off < 3.4) v = Math.max(v, Math.min(1, (1 - off / 3.4) * fade * 1.7) * (1 - e * 0.22))
              }
            }
            v *= 0.75 + 0.25 * (1 - d)
          } else {
            const f = terrain(x, y, t, level) * 0.5 + 0.5
            const band = frac(f * lines + level * 0.6)
            const line = Math.max(0, 1 - Math.abs(band - 0.5) * 7) // thin line
            v = line * (1 - d) ** 1.6 * (0.5 + level * 0.6)
          }
          v *= intensity
          if (v > 0 && lit(tile, x, y, v)) {
            const k = (y * w + x) * 4
            px[k] = color[0]
            px[k + 1] = color[1]
            px[k + 2] = color[2]
            px[k + 3] = 255
          }
        }
      }
      ctx.putImageData(img, 0, 0)
    }
  }
}

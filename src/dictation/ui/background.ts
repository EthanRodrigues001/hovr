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
const REACH = 130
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
          if (d >= 1) continue
          // A solid 1 px line mask (so lines stay clean and connected) whose DENSITY is dithered by the fade.
          let mask = false
          let fade = 0
          if (kind === 'ripples') {
            const dist = Math.hypot(x, y)
            for (const r of rings) {
              const age = t - r.born
              const radius = age * 85
              const life = (1 - age / 3) * r.strength
              for (let e = 0; e < 3; e++) {
                if (Math.abs(dist - (radius - e * 9)) < 1.5) {
                  mask = true
                  fade = Math.max(fade, Math.min(1, life * (1 - e * 0.22)))
                }
              }
            }
            fade *= 0.8 + 0.2 * (1 - d)
          } else {
            const f = terrain(x, y, t, level)
            const gx = terrain(x + 1, y, t, level) - f
            const gy = terrain(x, y + 1, t, level) - f
            const grad = Math.hypot(gx, gy) * 0.5 * lines + 1e-4 // band units per pixel
            const band = frac((f * 0.5 + 0.5) * lines + level * 0.6)
            const pd = Math.abs(band - 0.5) / grad // distance from the line centre, in pixels
            if (pd < 0.9) {
              mask = true
              fade = (1 - d) ** 0.8 * (0.75 + level * 0.5)
            }
          }
          if (!mask) continue
          if (lit(tile, x, y, Math.min(1, fade * intensity * 2.4))) {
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

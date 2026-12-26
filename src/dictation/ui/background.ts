/**
 * Dither backgrounds that grow from the top-left corner of the notch (or pill): Contours, Contours fine, Ripples.
 * Ported from the approved prototype (context/stt-ui-demos/07): a soft 0..1 field per 1 px cell, thresholded by a dither
 * matrix, drawn at partial alpha so it stays calm behind the animation and the text.
 */
import type { Background, DitherMethod } from '../../../shared/dictation/settings'
import { tileFor } from './dither'
import { RING_DRIP, RING_GAP, RING_LIFE, RING_SPEED } from './rippleTiming'
import { createGlBackground, type GlBackground } from './glBackground'
import type { RGB } from './palette'

interface Ring {
  born: number
  strength: number
}

export interface BackgroundDrawer {
  /** `intensity` scales the alpha: 1 for the notch, 0.5 for the pill (so text stays readable). */
  draw(ctx: CanvasRenderingContext2D, o: { w: number; h: number; t: number; level: number; color: RGB; intensity: number; dither: DitherMethod; kind: Background; /** Wider bands that reach further (1 = prototype). */ pattern?: number; /** Colour strength: below 1 is calmer, less vibrant (1 = prototype). */ tone?: number }): void
  reset(): void
}

const frac = (x: number): number => x - Math.floor(x)

/** Soft contour bands over a drifting height field. u, v are 0..1, `as` is the width/height ratio. */
function contour(lines: number, thick: number, reach = 1.25) {
  return (u: number, v: number, t: number, l: number, as: number): number => {
    const hg = 0.5 + 0.22 * Math.sin(u * as * 0.75 + t * 0.3) + 0.2 * Math.sin(v * 4.2 - t * 0.25 + u * 2.4) + 0.1 * Math.sin(u * as * 2 - v * 3 + t * 0.2)
    const q = frac(hg * lines + l * 0.8)
    const band = Math.max(0, 1 - Math.abs(q - 0.5) / thick)
    const cd = Math.hypot(u * as * 0.5, v) // distance from the top-left corner, in "heights"
    return Math.pow(band, 0.8) * Math.max(0, reach - cd * 1.05) * (0.85 + 0.35 * l) * 0.85
  }
}


/** Atkinson error-diffusion neighbours (dx, dy), hoisted so nothing is allocated per pixel. */
const ATKINSON: ReadonlyArray<readonly [number, number]> = [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]

function createCpuBackground(): BackgroundDrawer {
  let img: ImageData | null = null
  let field = new Float32Array(0)
  /** Distance of every pixel from the top-left corner: fixed for a given size, so computed once, not per frame. */
  let dist = new Float32Array(0)
  let rings: Ring[] = []
  let lastPeak = -9
  let lastDrip = -9

  return {
    reset() {
      rings = []
      lastPeak = -9
      lastDrip = -9
    },
    draw(ctx, o) {
      const { w, h, t, level, color: base, intensity, dither, kind } = o
      const pattern = o.pattern ?? 1
      const tone = o.tone ?? 1
      const color: RGB = [base[0] * tone, base[1] * tone, base[2] * tone]
      if (kind === 'none' || intensity <= 0) {
        ctx.clearRect(0, 0, w, h)
        return
      }
      if (!img || img.width !== w || img.height !== h) {
        img = ctx.createImageData(w, h)
        field = new Float32Array(w * h)
        dist = new Float32Array(w * h)
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dist[j * w + i] = Math.hypot(i, j)
      }
      const as = w / h

      if (kind === 'ripples') {
        // Thin rings from the corner: one on each voice peak, plus a gentle drip so it is never dead.
        if (level > 0.42 && t - lastPeak > RING_GAP) {
          lastPeak = t
          rings.push({ born: t, strength: 0.55 + 0.45 * level })
        }
        if (t - lastDrip > RING_DRIP) {
          lastDrip = t
          rings.push({ born: t, strength: 0.4 })
        }
        rings = rings.filter((r) => t - r.born < RING_LIFE)
        const wide = Math.sqrt(pattern) // a fuller pattern also means bolder rings
        const gain = 0.8 + pattern * 0.5
        for (let j = 0; j < h; j++) {
          for (let i = 0; i < w; i++) {
            const d = dist[j * w + i]
            let s = 0
            for (const r of rings) {
              const a = t - r.born
              const rad = a * RING_SPEED
              const life = Math.pow(1 - a / RING_LIFE, 1.3)
              s += Math.max(0, 1 - Math.abs(d - rad) / (1.5 * wide)) * life * r.strength
              s += Math.max(0, 1 - Math.abs(d - (rad - 8)) / (1.1 * wide)) * life * r.strength * 0.4
            }
            field[j * w + i] = Math.min(1, s * gain)
          }
        }
      } else {
        const f = kind === 'contoursFine' ? contour(9, 0.07 * pattern, 1.25 + (pattern - 1) * 0.9) : contour(5, 0.09 * pattern, 1.25 + (pattern - 1) * 0.9)
        for (let j = 0; j < h; j++) {
          for (let i = 0; i < w; i++) field[j * w + i] = f(i / (w - 1), j / (h - 1), t, level, as)
        }
      }

      const px = img.data
      px.fill(0)
      const alpha = Math.round((kind === 'ripples' ? 200 : 160) * Math.min(1, intensity))
      const put = (i: number, j: number, a = alpha): void => {
        const k = (j * w + i) * 4
        px[k] = color[0]
        px[k + 1] = color[1]
        px[k + 2] = color[2]
        px[k + 3] = a
      }
      if (dither === 'none') {
        // no grain: the field itself is the opacity
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(i, j, alpha * Math.max(0, Math.min(1, field[j * w + i])))
      } else if (dither === 'atkinson') {
        // True error diffusion (Atkinson): spreads 6/8 of each pixel's error to its neighbours.
        for (let j = 0; j < h; j++) {
          for (let i = 0; i < w; i++) {
            const old = field[j * w + i]
            const nw = old > 0.5 ? 1 : 0
            const e = (old - nw) / 8
            if (nw) put(i, j)
            for (const [dx, dy] of ATKINSON) {
              const a = i + dx
              const b = j + dy
              if (a >= 0 && a < w && b < h) field[b * w + a] += e
            }
          }
        }
      } else {
        const tile = tileFor(dither)
        for (let j = 0; j < h; j++) {
          for (let i = 0; i < w; i++) {
            const v = field[j * w + i]
            if (v > 0 && v > tile.t[(j % tile.h) * tile.w + (i % tile.w)]) put(i, j)
          }
        }
      }
      ctx.putImageData(img, 0, 0)
    }
  }
}

/**
 * The background drawer the UI uses: on the GPU (a fragment shader) whenever it can, on the CPU otherwise.
 * Atkinson is error diffusion, which is sequential and cannot run on the GPU, so it stays on the CPU.
 * If the GPU path ever fails (no WebGL2, context lost) it is dropped for good and the CPU drawer takes over.
 */
export function createBackground(): BackgroundDrawer {
  const cpu = createCpuBackground()
  let gpu: GlBackground | null | undefined // undefined = not tried yet
  return {
    reset() {
      cpu.reset()
      gpu?.reset()
    },
    draw(ctx, o) {
      const none = o.kind === 'none' || o.intensity <= 0
      if (!none && o.dither !== 'atkinson') {
        if (gpu === undefined) gpu = createGlBackground()
        if (gpu && gpu.draw(ctx, { ...o, pattern: o.pattern ?? 1, tone: o.tone ?? 1 })) return
      }
      cpu.draw(ctx, o)
    }
  }
}

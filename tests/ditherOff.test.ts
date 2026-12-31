import { describe, expect, it } from 'vitest'
import { createBackground } from '../src/dictation/ui/background'
import type { DitherMethod } from '../shared/dictation/settings'

/** The alpha values the CPU drawer wrote (no WebGL in node, so it is the one used). */
function alphas(dither: DitherMethod): number {
  let out = new Uint8ClampedArray()
  const ctx = {
    clearRect: () => undefined,
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img: { data: Uint8ClampedArray }) => (out = img.data)
  } as unknown as CanvasRenderingContext2D
  createBackground().draw(ctx, { w: 60, h: 34, t: 1, level: 0.6, color: [100, 150, 255], intensity: 1, dither, kind: 'contours' })
  return new Set(out.filter((_, i) => i % 4 === 3)).size
}

describe('dither off', () => {
  it('shades smoothly, where a dither is only lit or not', () => {
    expect(alphas('bayer4')).toBe(2)
    expect(alphas('none')).toBeGreaterThan(10)
  })
})

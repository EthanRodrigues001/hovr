/**
 * The "Edge glow" closed notch: one continuous light along the bottom, taller where a tool has more left,
 * with a bright rim that follows the notch (or island) outline. The labels are the caller's.
 */
import { useEffect, useId, useRef } from 'react'
import { hexToRgb } from '../dictation/ui/palette'
import { useStore } from '../store/appStore'
import { NOTCH } from '../../shared/notch'
import { blendAt } from './edgeLight'

const H = NOTCH.collapsedHeight
const K = 1.5 // the rim's inset from the outline

export function rimPath(w: number, island: boolean): string {
  const half = H / 2
  const r = half - K
  return island
    ? `M${half} ${K}H${w - half}a${r} ${r} 0 010 ${2 * r}H${half}a${r} ${r} 0 010 ${-2 * r}Z`
    : `M${K} 0V${half}a${r} ${r} 0 00${r} ${r}H${w - half}a${r} ${r} 0 00${r} ${-r}V0`
}

export interface GlowTool {
  color: string
  /** 0-100 left; null (no reading) casts no light. */
  remaining: number | null
  /** Centre of its label, in px from the left. */
  x: number
}

export function EdgeGlow({ width, tools }: { width: number; tools: GlowTool[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const island = useStore((s) => s.settings.notchShape === 'island')
  const still = useStore((s) => s.settings.reduceMotion)
  const key = tools.map((t) => `${t.color} ${t.remaining} ${t.x}`).join()

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const xs = tools.map((t) => t.x)
    const rgb = tools.map((t) => hexToRgb(t.color))
    const left = tools.map((t) => t.remaining ?? 0)
    const image = ctx.createImageData(width, H)
    const draw = (time: number): void => {
      for (let x = 0; x < width; x++) {
        const { i, j, k } = blendAt(x, xs)
        const share = left[i] + (left[j] - left[i]) * k
        const height = 3 + share * 0.17 + Math.sin(x * 0.07 + time * 1.6) * 1.3 + Math.sin(x * 0.031 - time)
        const color = rgb[i].map((c, n) => c + (rgb[j][n] - c) * k)
        for (let y = 0; y < H; y++) {
          const alpha = share <= 0 ? 0 : Math.max(0, 1 - (H - y - 0.5) / height) ** 1.3 * 0.68
          image.data.set([color[0], color[1], color[2], alpha * 255], (y * width + x) * 4)
        }
      }
      ctx.putImageData(image, 0, 0)
    }
    draw(0)
    if (still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = performance.now()
    const timer = window.setInterval(() => draw((performance.now() - start) / 1000), 1000 / 15)
    return () => window.clearInterval(timer)
    // `key` stands for `tools`, which is a new array on every render
  }, [key, width, still])

  return (
    <>
      <canvas ref={ref} width={width} height={H} className={island ? 'is-island' : undefined} aria-hidden />
      <svg width={width} height={H} aria-hidden>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={width} y1="0" y2="0">
          {tools.map((t, i) => (
            <stop key={i} offset={t.x / width} stopColor={t.color} />
          ))}
        </linearGradient>
        <path d={rimPath(width, island)} stroke={`url(#${id})`} />
      </svg>
    </>
  )
}

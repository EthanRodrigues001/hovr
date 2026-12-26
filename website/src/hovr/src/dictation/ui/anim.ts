/**
 * Notch animations (Bolt, Arc, Silk, Strands, Dot scope). Each draws into a small canvas from the shared
 * `level` (0..1) and a mode. They are cheap on purpose: hovr runs with software compositing.
 */
import type { NotchAnimation } from '../../../shared/dictation/settings'
import { lighten, rgba, type RGB } from './palette'
import type { NotchMode } from './levelBus'

export interface AnimInput {
  w: number
  h: number
  /** Seconds. */
  t: number
  level: number
  color: RGB
  mode: NotchMode
}

export interface Animation {
  draw(ctx: CanvasRenderingContext2D, i: AnimInput): void
}

const smooth = (x: number): number => x * x * (3 - 2 * x)

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

/** Amplitude 0..1 for the current mode: recording follows the mic, other modes stay calm. */
function amp(i: AnimInput): number {
  return i.mode === 'recording' ? 0.1 + Math.min(1, i.level * 1.6) * 0.9 : 0.16
}

function stroke(ctx: CanvasRenderingContext2D, pts: number[], width: number, style: string): void {
  ctx.beginPath()
  ctx.moveTo(pts[0], pts[1])
  for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1])
  ctx.lineWidth = width
  ctx.strokeStyle = style
  ctx.stroke()
}

// ---- Bolt ---------------------------------------------------------------------------------------------

function bolt(): Animation {
  const N = 40
  const FPS = 18
  let frame = -1
  let prev = new Float32Array(N)
  let next = new Float32Array(N)
  let forks: Array<{ at: number; dir: number; len: number; seed: number }> = []
  let sparks: Array<{ x: number; y: number }> = []
  const fill = (a: Float32Array, r: () => number) => {
    for (let k = 0; k < N; k++) a[k] = r() * 2 - 1
  }
  return {
    draw(ctx, i) {
      const f = Math.floor(i.t * FPS)
      if (f !== frame) {
        frame = f
        const r = rng(f * 7919 + 13)
        prev = next
        next = new Float32Array(N)
        fill(next, r)
        forks = Array.from({ length: 2 + Math.floor(r() * 2) }, () => ({ at: 0.15 + r() * 0.7, dir: r() < 0.5 ? -1 : 1, len: 0.08 + r() * 0.12, seed: r() }))
        sparks = Array.from({ length: 4 }, () => ({ x: r(), y: r() * 2 - 1 }))
      }
      const mix = smooth(i.t * FPS - f)
      const a = amp(i) * i.h * 0.42
      const mid = i.h / 2
      const pts: number[] = []
      for (let k = 0; k < N; k++) {
        const x = (k / (N - 1)) * i.w
        const env = Math.sin((Math.PI * k) / (N - 1)) ** 0.6
        const v = (prev[k] + (next[k] - prev[k]) * mix) * env
        pts.push(x, mid + v * a)
      }
      const core = lighten(i.color, 0.6)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      stroke(ctx, pts, 5, rgba(i.color, 0.16))
      stroke(ctx, pts, 2.2, rgba(i.color, 0.85))
      // forks: short side branches
      for (const fk of forks) {
        const idx = Math.floor(fk.at * (N - 1)) * 2
        const fp = [pts[idx], pts[idx + 1]]
        const r = rng(Math.floor(fk.seed * 1e6))
        let x = fp[0]
        let y = fp[1]
        for (let s = 0; s < 5; s++) {
          x += fk.len * i.w * 0.22
          y += fk.dir * (r() * 0.5 + 0.2) * a * 0.5
          fp.push(x, y)
        }
        stroke(ctx, fp, 1.1, rgba(i.color, 0.55))
      }
      stroke(ctx, pts, 1, rgba(core, 0.95))
      ctx.fillStyle = rgba(core, 0.9)
      for (const s of sparks) ctx.fillRect(s.x * i.w, mid + s.y * a * 1.2, 1.2, 1.2)
    }
  }
}

// ---- Arc ----------------------------------------------------------------------------------------------

function arc(): Animation {
  return {
    draw(ctx, i) {
      const N = 64
      const a = amp(i) * i.h * 0.4
      const mid = i.h / 2
      const pts: number[] = []
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1)
        const env = Math.sin(Math.PI * u) ** 0.7
        const v =
          Math.sin(u * 9 + i.t * 5.2) * 0.55 +
          Math.sin(u * 17 - i.t * 7.7 + 1.3) * 0.3 +
          Math.sin(u * 31 + i.t * 11.1 + 2.1) * 0.15
        pts.push(u * i.w, mid + v * env * a)
      }
      ctx.lineJoin = 'round'
      stroke(ctx, pts, 5, rgba(i.color, 0.16))
      stroke(ctx, pts, 2, rgba(i.color, 0.9))
      stroke(ctx, pts, 0.9, rgba(lighten(i.color, 0.6), 0.95))
    }
  }
}

// ---- Silk and Strands ---------------------------------------------------------------------------------

function ribbon(lines: number, braid: boolean): Animation {
  return {
    draw(ctx, i) {
      const N = 56
      const a = amp(i) * i.h * 0.42
      const mid = i.h / 2
      const all: number[][] = []
      for (let l = 0; l < lines; l++) {
        const ph = (l / lines) * Math.PI * 2
        const pts: number[] = []
        for (let k = 0; k < N; k++) {
          const u = k / (N - 1)
          const pinch = Math.sin(Math.PI * u) ** (braid ? 0.8 : 1.4)
          const v = braid
            ? Math.sin(u * 7 + i.t * 3.4 + ph) * Math.cos(u * 3 - i.t * 1.6 + ph * 0.5)
            : Math.sin(u * 5 + i.t * 2.6 + ph * 1.7) * (0.55 + 0.45 * Math.sin(u * 2 + i.t + ph))
          pts.push(u * i.w, mid + v * pinch * a)
        }
        all.push(pts)
      }
      if (braid && all.length >= 3) {
        // soft fill between the outer lines
        ctx.beginPath()
        const a0 = all[0]
        const a2 = all[2]
        ctx.moveTo(a0[0], a0[1])
        for (let k = 2; k < a0.length; k += 2) ctx.lineTo(a0[k], a0[k + 1])
        for (let k = a2.length - 2; k >= 0; k -= 2) ctx.lineTo(a2[k], a2[k + 1])
        ctx.closePath()
        ctx.fillStyle = rgba(i.color, 0.1)
        ctx.fill()
      }
      ctx.lineJoin = 'round'
      all.forEach((pts, l) => {
        stroke(ctx, pts, braid ? 4.5 : 3.5, rgba(i.color, 0.12))
        stroke(ctx, pts, braid ? 1.5 : 1.1, rgba(l % 2 ? lighten(i.color, 0.4) : i.color, braid ? 0.9 : 0.75))
      })
    }
  }
}

// ---- Dot scope ----------------------------------------------------------------------------------------

function dotscope(): Animation {
  return {
    draw(ctx, i) {
      const step = 4
      const cols = Math.floor(i.w / step)
      const rows = Math.max(3, Math.floor(i.h / step))
      const a = amp(i) * (rows / 2 - 0.5)
      const mid = (rows - 1) / 2
      for (let cx = 0; cx < cols; cx++) {
        const u = cx / (cols - 1)
        const edge = Math.sin(Math.PI * u) ** 0.8 // dots fade AND shrink toward both edges
        const t1 = mid + Math.sin(u * 8 + i.t * 3.1) * a * edge
        const t2 = mid + Math.sin(u * 8 + i.t * 3.1 + 2.1) * Math.cos(u * 3 - i.t) * a * edge
        for (let ry = 0; ry < rows; ry++) {
          const near = Math.max(0, 1 - Math.min(Math.abs(ry - t1), Math.abs(ry - t2)) * 0.9)
          const v = (0.14 + near * 0.86) * edge
          if (v < 0.05) continue
          const r = (0.5 + v * 1.1) * (0.4 + 0.6 * edge)
          ctx.fillStyle = rgba(near > 0.6 ? lighten(i.color, 0.35) : i.color, Math.min(1, v + 0.1))
          ctx.beginPath()
          ctx.arc(cx * step + step / 2 + (i.w - cols * step) / 2, ry * step + (i.h - rows * step) / 2 + step / 2, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  }
}

export function createAnimation(kind: NotchAnimation): Animation {
  switch (kind) {
    case 'arc':
      return arc()
    case 'silk':
      return ribbon(3, true)
    case 'strands':
      return ribbon(5, false)
    case 'dotscope':
      return dotscope()
    default:
      return bolt()
  }
}

/** Horizontal taper: fully faded at 0% and 100%, solid between 14% and 86%. */
export function applyTaper(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, w, 0)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(0.14, 'rgba(0,0,0,1)')
  g.addColorStop(0.86, 'rgba(0,0,0,1)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
}

/** White band sweeping along the animation while transcribing (about 0.8 s per pass). */
export function applySweep(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const p = (t % 0.8) / 0.8
  const cx = -0.25 * w + p * 1.5 * w
  const g = ctx.createLinearGradient(cx - w * 0.2, 0, cx + w * 0.2, 0)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.95)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
}

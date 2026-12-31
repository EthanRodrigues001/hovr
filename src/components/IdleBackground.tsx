/**
 * Optional dither background behind the everyday (collapsed) notch. Anchored top-left like the dictation one.
 * Kept cheap: a slow 10 fps drift, a single still frame with reduced motion, nothing at all when set to None.
 */
import { useEffect, useRef } from 'react'
import type { Background, DictationSettings } from '../../shared/dictation/settings'
import { createBackground } from '../dictation/ui/background'
import { ACCENT_HEX, hexToRgb } from '../dictation/ui/palette'
import { useAtRest } from './settings/previewRest'

export const IDLE_W = 320
export const IDLE_H = 34

interface Props {
  kind: Background
  look: Pick<DictationSettings, 'accent' | 'dither'>
  reduceMotion: boolean
}

export function IdleBackground({ kind, look, reduceMotion }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const rest = useAtRest()
  const at = useRef(0)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, IDLE_W, IDLE_H)
    if (kind === 'none') return
    const bg = createBackground()
    // Nothing is being said here, so a gentle fake pulse every ~1.6 s keeps ripples and the contour drift visible.
    // For ripples only the pulse peaks fire a ring.
    const draw = (t: number): void => {
      const pulse = Math.max(0, Math.sin(t * 3.9)) ** 6
      bg.draw(ctx, { w: IDLE_W, h: IDLE_H, t, level: kind === 'ripples' ? (pulse > 0.3 ? 0.6 : 0.2) : 0.35 + pulse * 0.5, color: hexToRgb(ACCENT_HEX[look.accent]), intensity: 0.8, pattern: 1.7, tone: 0.7, dither: look.dither, kind })
    }
    draw(reduceMotion ? 0 : at.current)
    if (reduceMotion || rest) return
    const start = performance.now() - at.current * 1000
    const id = window.setInterval(() => draw((at.current = (performance.now() - start) / 1000)), 1000 / 10)
    return () => window.clearInterval(id)
  }, [kind, look.accent, look.dither, reduceMotion, rest])
  if (kind === 'none') return null
  return <canvas key={kind} ref={ref} className="idle-bg" width={IDLE_W} height={IDLE_H} aria-hidden />
}

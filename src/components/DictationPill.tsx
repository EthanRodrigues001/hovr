/**
 * The bottom capsule that streams dictated text: grey while tentative, white once final.
 * Pure display (props in, pixels out) so Settings > Appearance previews the exact same thing the real pill window shows.
 */
import { useEffect, useRef } from 'react'
import type { Background, DictationSettings, PillLayout } from '../../shared/dictation/settings'
import { createBackground } from '../dictation/ui/background'
import { bus } from '../dictation/ui/levelBus'
import { ACCENT_HEX, hexToRgb } from '../dictation/ui/palette'

export interface PillWord {
  text: string
  final: boolean
}

interface Props {
  words: PillWord[]
  layout: PillLayout
  background: Background
  look: Pick<DictationSettings, 'accent' | 'dither'>
  reduceMotion: boolean
  /** Shown when there are no words yet. */
  placeholder?: string
  width?: number
}

export const PILL_H = 34

/** Half-intensity dither behind the text so it stays readable. */
function PillBackground({ background, look, reduceMotion, width }: Pick<Props, 'background' | 'look' | 'reduceMotion'> & { width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const cfg = useRef({ background, look, reduceMotion })
  cfg.current = { background, look, reduceMotion }
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const bg = createBackground()
    let raf = 0
    let last = 0
    const start = performance.now()
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      if (now - last < 1000 / 24) return
      last = now
      const c = cfg.current
      bg.draw(ctx, {
        w: width,
        h: PILL_H,
        t: c.reduceMotion ? 0 : (now - start) / 1000,
        level: c.reduceMotion ? 0.2 : Math.max(0.15, bus.level),
        color: hexToRgb(ACCENT_HEX[c.look.accent]),
        intensity: 0.5,
        dither: c.look.dither,
        kind: c.reduceMotion ? 'none' : c.background
      })
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [width])
  return <canvas ref={ref} className="pill-bg" width={width} height={PILL_H} />
}

export function DictationPill({ words, layout, background, look, reduceMotion, placeholder = 'Listening', width = 360 }: Props) {
  return (
    <div className="dpill" style={{ width }}>
      {background !== 'none' && <PillBackground background={background} look={look} reduceMotion={reduceMotion} width={width} />}
      <div className="dpill-text">
        {words.length === 0 ? (
          <span className="dw dw-hint">{placeholder}</span>
        ) : (
          <span className="dpill-run">
            {words.map((w, i) => (
              <span key={i} className={`dw ${w.final ? 'dw-final' : 'dw-tent'}`}>
                {w.text}{' '}
              </span>
            ))}
          </span>
        )}
      </div>
      {layout === 'escHint' && <kbd className="dpill-esc">Esc</kbd>}
    </div>
  )
}

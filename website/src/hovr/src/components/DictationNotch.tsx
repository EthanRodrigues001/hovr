/**
 * What the notch shows while dictating: a dither background growing from the top-left corner and one of the
 * five animations, or a ring with a check / X when it ends. The loop only runs while this is mounted.
 */
import { useEffect, useRef } from 'react'
import type { DictationSettings } from '../../shared/dictation/settings'
import { applySweep, applyTaper, createAnimation } from '../dictation/ui/anim'
import { createBackground } from '../dictation/ui/background'
import { stepLevel, type NotchMode } from '../dictation/ui/levelBus'
import { ACCENT_HEX, STATE_HEX, hexToRgb } from '../dictation/ui/palette'

export const DICT_NOTCH = { width: 250, height: 34 } as const
const ANIM_W = 170
const ANIM_H = 24
// Display rate (60 Hz, minus slack so a frame is never skipped by timer jitter). Smooth with the GPU on; still light without it.
const FRAME_MS = 15

interface Props {
  mode: Exclude<NotchMode, 'off'>
  look: Pick<DictationSettings, 'notchAnimation' | 'accent' | 'notchBackground' | 'dither'>
  reduceMotion: boolean
}

export function DictationNotch({ mode, look, reduceMotion }: Props) {
  const bgRef = useRef<HTMLCanvasElement>(null)
  const animRef = useRef<HTMLCanvasElement>(null)
  const props = useRef({ mode, look, reduceMotion })
  props.current = { mode, look, reduceMotion }

  useEffect(() => {
    const bgCtx = bgRef.current?.getContext('2d')
    const aCtx = animRef.current?.getContext('2d')
    if (!bgCtx || !aCtx) return
    const bg = createBackground()
    let anim = createAnimation(props.current.look.notchAnimation)
    let animKind = props.current.look.notchAnimation
    let raf = 0
    let last = 0
    let bgLast = 0
    let start = performance.now()

    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      if (now - last < FRAME_MS) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const { mode: m, look: lk, reduceMotion: rm } = props.current
      if (lk.notchAnimation !== animKind) {
        animKind = lk.notchAnimation
        anim = createAnimation(animKind)
      }
      const t = rm ? 0 : (now - start) / 1000
      const level = rm ? 0.25 : m === 'recording' ? stepLevel(dt) : 0.2
      const accent = hexToRgb(ACCENT_HEX[lk.accent])
      const stateColor = m === 'transcribing' ? hexToRgb(STATE_HEX.transcribing) : m === 'done' ? hexToRgb(STATE_HEX.done) : m === 'failed' ? hexToRgb(STATE_HEX.failed) : accent

      // background: pixel-by-pixel on the CPU and slow-moving, so it is drawn at 30 fps; the waveform below runs at full rate
      if (now - bgLast >= 32) {
      bgLast = now
        bg.draw(bgCtx, {
          w: DICT_NOTCH.width,
          h: DICT_NOTCH.height,
          t,
          level,
          color: stateColor,
          intensity: 1,
          // While speaking: a fuller pattern in a calmer colour. Transcribing keeps the original strength.
          pattern: m === 'recording' ? 1.7 : 1,
          tone: m === 'recording' ? 0.62 : 1,
          dither: lk.dither,
          kind: rm ? 'none' : lk.notchBackground
        })
      }

      aCtx.clearRect(0, 0, ANIM_W, ANIM_H)
      if (m === 'recording' || m === 'transcribing') {
        aCtx.globalAlpha = m === 'transcribing' ? 0.5 : 1
        anim.draw(aCtx, { w: ANIM_W, h: ANIM_H, t, level, color: accent, mode: m })
        aCtx.globalAlpha = 1
        if (m === 'transcribing' && !rm) applySweep(aCtx, ANIM_W, ANIM_H, t)
        applyTaper(aCtx, ANIM_W, ANIM_H)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      bg.reset()
    }
  }, [])

  const ending = mode === 'done' || mode === 'failed'
  const endLabel = mode === 'failed' ? 'Dictation failed. Open Settings > Voice typing to check the model and microphone.' : 'Dictation done'
  return (
    <div className="dict-notch" aria-hidden={ending ? undefined : true} role={ending ? 'img' : undefined} aria-label={ending ? endLabel : undefined} title={ending ? endLabel : undefined}>
      <canvas ref={bgRef} className="dict-bg" width={DICT_NOTCH.width} height={DICT_NOTCH.height} />
      <canvas ref={animRef} className="dict-anim" width={ANIM_W} height={ANIM_H} style={{ opacity: ending ? 0 : 1 }} />
      {ending && (
        <svg className="dict-end" width="22" height="22" viewBox="0 0 26 26">
          <circle cx="13" cy="13" r="11" fill="none" stroke={mode === 'done' ? STATE_HEX.done : STATE_HEX.failed} strokeWidth="1.5" />
          {mode === 'done' ? (
            <path d="M8 13.5l3.6 3.6L18 10" fill="none" stroke={STATE_HEX.done} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M9 9l8 8M17 9l-8 8" fill="none" stroke={STATE_HEX.failed} strokeWidth="1.8" strokeLinecap="round" />
          )}
        </svg>
      )}
    </div>
  )
}

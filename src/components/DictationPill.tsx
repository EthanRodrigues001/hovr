/**
 * The bottom capsule: streams dictated text (grey while tentative, white once final) or shows one short status
 * (icon + bold title + grey detail), following the approved 07 prototype.
 * Pure display (props in, pixels out) so Settings > Appearance previews exactly what the real pill window shows.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Background, DictationSettings, PillLayout } from '../../shared/dictation/settings'
import { truncateAtWord } from '../dictation/errorText'
import { createBackground } from '../dictation/ui/background'
import { bus, stepLevel } from '../dictation/ui/levelBus'
import { ACCENT_HEX, STATE_HEX, hexToRgb } from '../dictation/ui/palette'
import { useAtRest } from './settings/previewRest'

export interface PillWord {
  text: string
  final: boolean
  /** My words page: marks the misheard word and its replacement. */
  tone?: 'bad' | 'good'
}

export type PillIcon = 'spinner' | 'check' | 'quiet' | 'micoff' | 'x' | 'alert'

export interface PillStatus {
  icon?: PillIcon
  title: string
  detail?: string
  /** Show the Esc keycap (when the layout asks for it). */
  esc?: boolean
  shake?: boolean
  /** Title scrambles through symbols and resolves left to right (Transcribing). */
  scramble?: boolean
}

interface Props {
  words: PillWord[]
  status?: PillStatus
  layout: PillLayout
  background: Background
  look: Pick<DictationSettings, 'accent' | 'dither'>
  reduceMotion: boolean
}

export const PILL_H = 28 // the closed notch's height (.dpill in notch.css)
/** Longest status title shown whole; longer engine errors are cut at a word with an ellipsis (full text in the tooltip). */
const TITLE_MAX = 48

const GLYPHS = '▒░▓#%@&*+=?/<>'.split('')

function Scramble({ text, still }: { text: string; still: boolean }) {
  const [, tick] = useState(0)
  const rest = useAtRest()
  useEffect(() => {
    if (still || rest) return
    const id = window.setInterval(() => tick((n) => n + 1), 70)
    return () => window.clearInterval(id)
  }, [still, rest])
  const p = still ? 1 : Math.min(1, ((performance.now() / 1000) % 3) / 1.5)
  return <>{[...text].map((c, i) => (i < p * text.length ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join('')}</>
}

const S = { fill: 'none', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Icon({ kind }: { kind: PillIcon }): ReactNode {
  switch (kind) {
    case 'spinner':
      return (
        <svg className="pi dsp" viewBox="0 0 16 16">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4
            return <circle key={i} cx={8 + 5.3 * Math.sin(a)} cy={8 - 5.3 * Math.cos(a)} r="1.25" fill={STATE_HEX.transcribing} style={{ animationDelay: `${(-0.9 + i * 0.1125).toFixed(3)}s` }} />
          })}
        </svg>
      )
    case 'check':
      return (
        <svg className="pi ckd" viewBox="0 0 16 16" stroke={STATE_HEX.done} {...S}>
          <circle cx="8" cy="8" r="6.4" />
          <path className="c" d="M5.2 8.2l2 2 3.6-4" />
        </svg>
      )
    case 'quiet':
      return (
        <svg className="pi fl" viewBox="0 0 16 16" stroke={STATE_HEX.warn} strokeWidth="2" strokeLinecap="round" fill="none">
          {[2.5, 5.25, 8, 10.75, 13.5].map((x) => (
            <path key={x} d={`M${x} 8v.01`} />
          ))}
        </svg>
      )
    case 'micoff':
      return (
        <svg className="pi" viewBox="0 0 16 16" stroke={STATE_HEX.warn} {...S}>
          <rect x="5.75" y="1.75" width="4.5" height="8" rx="2.25" />
          <path d="M3 7.75a5 5 0 008.2 3.8M8 12.75v1.75M2.5 2.5l11 11" />
        </svg>
      )
    case 'x':
      return (
        <svg className="pi" viewBox="0 0 16 16" stroke={STATE_HEX.cancelled} {...S}>
          <circle cx="8" cy="8" r="6.4" />
          <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />
        </svg>
      )
    case 'alert':
      return (
        <svg className="pi" viewBox="0 0 16 16" stroke={STATE_HEX.failed} {...S}>
          <circle cx="8" cy="8" r="6.4" />
          <path d="M8 4.8v3.8M8 11.2v.01" />
        </svg>
      )
  }
}

/** Half-intensity dither behind the content so it stays readable. Follows the pill's own size. */
/** The pattern takes the colour of what the pill is saying: blue transcribing, green pasted, orange for "didn't catch that" / muted, red for errors. */
function stateColor(icon: PillIcon | undefined): string | null {
  switch (icon) {
    case 'spinner':
      return STATE_HEX.transcribing
    case 'check':
      return STATE_HEX.done
    case 'quiet':
    case 'micoff':
      return STATE_HEX.warn
    case 'x':
      return STATE_HEX.cancelled
    case 'alert':
      return STATE_HEX.failed
    default:
      return null
  }
}

function PillBackground({ host, background, look, reduceMotion, color }: Pick<Props, 'background' | 'look' | 'reduceMotion'> & { host: React.RefObject<HTMLDivElement | null>; color: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const rest = useAtRest()
  const cfg = useRef({ background, look, reduceMotion, color, rest })
  cfg.current = { background, look, reduceMotion, color, rest }
  const wake = useRef(() => {})
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const bg = createBackground()
    let raf = 0
    let last = 0
    let elapsed = 0
    const frame = (now: number): void => {
      raf = cfg.current.rest ? 0 : requestAnimationFrame(frame)
      // The pattern drifts slowly and is drawn pixel by pixel on the CPU, so 30 fps looks the same and costs half.
      if (now - last < 32) return
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      elapsed += dt
      stepLevel(dt)
      const w = Math.round(host.current?.offsetWidth ?? 0)
      if (w < 20) return
      if (cv.width !== w || cv.height !== PILL_H) {
        cv.width = w
        cv.height = PILL_H
      }
      const c = cfg.current
      bg.draw(ctx, {
        w,
        h: PILL_H,
        t: c.reduceMotion ? 0 : elapsed,
        level: c.reduceMotion ? 0.2 : Math.max(0.2, bus.level),
        color: hexToRgb(c.color ?? ACCENT_HEX[c.look.accent]),
        intensity: 0.9,
        pattern: 2.4, // the pill is wide and short: let the pattern reach across it
        tone: 0.8,
        dither: c.look.dither,
        kind: c.reduceMotion ? 'none' : c.background
      })
    }
    raf = requestAnimationFrame(frame)
    wake.current = () => {
      if (raf) return
      last = 0
      raf = requestAnimationFrame(frame)
    }
    return () => cancelAnimationFrame(raf)
  }, [host])
  useEffect(() => {
    if (!rest) wake.current()
  }, [rest])
  return <canvas ref={ref} className="pill-bg" width={360} height={PILL_H} />
}

export function DictationPill({ words, status, layout, background, look, reduceMotion }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const streaming = words.length > 0
  return (
    <div ref={host} className={`dpill ${streaming ? 'dpill-stream' : ''}`}>
      {background !== 'none' && <PillBackground host={host} background={background} look={look} reduceMotion={reduceMotion} color={streaming ? null : stateColor(status?.icon)} />}
      {streaming ? (
        <div className="dpill-text">
          <span className="dpill-run">
            {words.map((w, i) => (
              <span key={i} className={`dw ${w.final ? 'dw-final' : 'dw-tent'} ${w.tone ? `dw-${w.tone}` : ''}`}>
                {w.text}{' '}
              </span>
            ))}
          </span>
        </div>
      ) : (
        status && (
          <>
            {status.icon && <Icon kind={status.icon} />}
            <span className={`dt ${status.shake && !reduceMotion ? 'shake' : ''}`} title={status.title.length > TITLE_MAX ? status.title : undefined}>
              {status.scramble ? <Scramble text={status.title} still={reduceMotion} /> : truncateAtWord(status.title, TITLE_MAX)}
            </span>
            {status.detail && <span className="dd">{truncateAtWord(status.detail, 40)}</span>}
          </>
        )
      )}
      {layout === 'escHint' && (streaming || status?.esc) && <kbd className="dpill-esc">Esc</kbd>}
    </div>
  )
}

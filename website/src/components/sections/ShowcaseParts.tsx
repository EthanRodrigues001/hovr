'use client'

import { motion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useEffect, useRef } from 'react'

/** Marker-style arrows. Each is drawn in its own box, ends at `end`, and the head follows the last stretch of the line. */
const ARROWS = {
  swoosh: { w: 200, h: 70, d: 'M10 8C60 -8 122 6 150 34C158 41 163 47 168 52', prev: [150, 34], end: [168, 52] },
  hook: { w: 140, h: 90, d: 'M22 6C-2 30 12 70 44 62C62 56 50 44 40 54C48 74 90 78 116 72', prev: [90, 77], end: [116, 72] },
  arc: { w: 100, h: 60, d: 'M6 12C30 -6 70 -4 80 20C84 30 85 38 86 46', prev: [85, 38], end: [86, 46] },
  wave: { w: 100, h: 60, d: 'M6 8C30 30 40 -8 62 14C76 28 82 34 86 46', prev: [82, 34], end: [86, 46] }
} satisfies Record<string, { w: number; h: number; d: string; prev: number[]; end: number[] }>

// uneven wings, so the head looks drawn and not stamped
function head({ prev, end }: { prev: number[]; end: number[] }) {
  const a = Math.atan2(end[1] - prev[1], end[0] - prev[0]) + Math.PI
  const p = (r: number, l: number) => `${(end[0] + l * Math.cos(a + r)).toFixed(1)} ${(end[1] + l * Math.sin(a + r)).toFixed(1)}`
  return `M${p(0.5, 18)}L${end[0]} ${end[1]}L${p(-0.62, 14)}`
}

type Arrow = keyof typeof ARROWS
export interface Note { text: string; x: number; y: number; arrow: Arrow; ax: number; ay: number; flip?: 'x' | 'y' | 'xy' }
// positions are px on the 1280x800 desktop; white ink sits on the dark dither beside or below the notch

// the wallpaper has pale bands: a tight dark edge keeps the white ink readable on them
const INK_SHADOW = '0 0 4px rgba(5,8,40,.9), 0 0 10px rgba(5,8,40,.7), 0 1px 2px rgba(5,8,40,.9)'

/** Handwritten white notes with self-drawing arrows, placed in px on the 1280x800 desktop. Remount (key) to replay. */
export function Notes({ notes }: { notes: Note[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {notes.map((n, i) => {
        const spec = ARROWS[n.arrow]
        const d = 0.6 + i * 0.5
        const draw = (x: number) => ({ initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: 0.7, delay: d + x, ease: 'easeInOut' as const } })
        return (
          <div key={n.text}>
            <motion.p
              className="absolute whitespace-pre-line text-[30px] leading-[1.05] text-white"
              style={{ left: n.x, top: n.y, fontFamily: 'var(--font-hand), cursive', textShadow: INK_SHADOW }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: d }}
            >
              {n.text}
            </motion.p>
            <svg
              viewBox={`0 0 ${spec.w} ${spec.h}`}
              fill="none"
              stroke="#fff"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`absolute overflow-visible ${n.flip === 'x' ? '-scale-x-100' : n.flip === 'y' ? '-scale-y-100' : n.flip === 'xy' ? '-scale-100' : ''}`}
              style={{ left: n.ax, top: n.ay, width: spec.w, height: spec.h }}
            >
              <motion.path d={spec.d} {...draw(0.3)} strokeWidth={3.2} />
              <motion.path d={spec.d} {...draw(0.3)} strokeWidth={1.2} className="translate-x-[1.2px] translate-y-[1px] opacity-50" />
              <motion.path d={head(spec)} {...draw(0.95)} />
            </svg>
          </div>
        )
      })}
    </div>
  )
}

/** Progress fill on the active pill: a scaleX animation (compositor only). Reduced motion: a still, full fill and no auto-advance. */
function Fill({ ms, hold, onEnd }: { ms: number; hold: boolean; onEnd: () => void }) {
  const el = useRef<HTMLSpanElement>(null)
  const anim = useRef<Animation | null>(null)
  const end = useRef(onEnd)
  useEffect(() => {
    end.current = onEnd
  })
  useEffect(() => {
    if (!el.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.current.style.transform = 'scaleX(1)'
      return
    }
    const a = el.current?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, easing: 'linear', fill: 'forwards' })
    if (!a) return
    anim.current = a
    a.onfinish = () => end.current()
    return () => a.cancel()
  }, [ms])
  useEffect(() => {
    if (hold) anim.current?.pause()
    else anim.current?.play()
  }, [hold])
  return <span ref={el} className="absolute inset-0 origin-left bg-foreground/[0.1]" style={{ transform: 'scaleX(0)' }} />
}

/** Pause button and one pill per step; the active pill fills as a progress bar and hands over to the next when full. */
export function PillRow({ id = 'pills', labels, active, hold, ms, onPick, onHold, onEnd }: { id?: string; labels: readonly string[]; active: number; hold: boolean; ms: number; onPick: (i: number) => void; onHold: () => void; onEnd: () => void }) {
  const list = useRef<HTMLOListElement>(null)
  // on phones the tabs scroll sideways: keep the active one centred (scrolls the row only, never the page)
  useEffect(() => {
    const ol = list.current
    const li = ol?.children[active] as HTMLElement | undefined
    if (ol && li && ol.scrollWidth > ol.clientWidth) ol.scrollTo({ left: li.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2, behavior: 'smooth' })
  }, [active])
  return (
    <div className="flex w-full max-w-[1100px] items-stretch gap-1.5">
      <button
        onClick={onHold}
        aria-label={hold ? 'Play' : 'Pause'}
        className="grid size-10 shrink-0 place-items-center md:size-9 rounded-full bg-white/[0.05] text-white/70 transition-colors hover:text-white"
      >
        {hold ? <Play size={14} /> : <Pause size={14} />}
      </button>
      <ol
        ref={list}
        role="tablist"
        aria-label="Views"
        onKeyDown={(e) => {
          const n = labels.length
          const to = e.key === 'ArrowRight' ? (active + 1) % n : e.key === 'ArrowLeft' ? (active + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
          if (to < 0) return
          e.preventDefault()
          onPick(to)
          document.getElementById(`${id}-tab-${to}`)?.focus()
        }}
        className="flex min-w-0 flex-1 gap-1.5 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
        {labels.map((label, i) => (
          <li key={label} role="presentation" className="min-w-0 flex-1 max-sm:flex-none">
            <button
              role="tab"
              id={`${id}-tab-${i}`}
              aria-selected={i === active}
              aria-controls={`${id}-panel`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => onPick(i)}
              className={`relative h-10 w-full overflow-hidden rounded-full bg-white/[0.05] px-2 text-[13px] max-sm:px-4 md:h-9 font-semibold tracking-[-0.01em] transition-colors ${i === active ? 'text-white' : 'text-white/65 hover:text-white'}`}
            >
              {i === active && <Fill key={active} ms={ms} hold={hold} onEnd={onEnd} />}
              <span className="relative">{label}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

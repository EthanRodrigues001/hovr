'use client'

import { motion, useInView, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { AlignLeft, BatteryFull, ChevronUp, Folder, Globe, LayoutGrid, Search, SquareTerminal, Volume2, Wifi } from 'lucide-react'
import { Notch } from '@/hovr/src/components/Notch'
import { useStore } from '@/hovr/src/store/appStore'
import { DitherWallpaper } from './DitherWallpaper'
import { DictationNotch } from '@/hovr/src/components/DictationNotch'
import { DictationPill, type PillStatus, type PillWord } from '@/hovr/src/components/DictationPill'
import { bus } from '@/hovr/src/dictation/ui/levelBus'
import { NotepadWindow } from './NotepadWindow'
import { WindowsIcon } from './WindowsIcon'

const SW = 1280
const SH = 800
const ZOOM = 1.2
const PUSH = 1.04 // zoom reached by the time the card fills the screen
/** The notch sits at the top centre of the screen: the zoom pivots on it, so it stays put while the laptop grows around it. */
const PIVOT = '50% 19%'

/** The Windows desktop, drawn at a fixed size and scaled to the screen it sits in. */
const LINE = 'the plan is to ship the dictation update on Friday'
const WORDS = LINE.split(' ')

/** Windows 11 taskbar: centred icons with an open-app marker, tray on the right. Drawn for a 1280px-wide desktop stage. */
export function Taskbar({ notepad = false }: { notepad?: boolean }) {
  return (
        <div className="absolute inset-x-0 -bottom-px flex h-[41px] items-center border-t border-white/20 bg-[#14161c]/45 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
          <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1">
            {[
              { i: <WindowsIcon size={17} />, c: 'text-[#4cc2ff]' },
              { i: <Search size={16} strokeWidth={1.8} />, c: 'text-white/85' },
              { i: <LayoutGrid size={16} strokeWidth={1.8} />, c: 'text-white/85' },
              { i: <Folder size={17} strokeWidth={1.8} fill="currentColor" fillOpacity={0.25} />, c: 'text-[#f5c542]', open: true },
              { i: <Globe size={17} strokeWidth={1.8} />, c: 'text-[#5eb4ff]', open: true },
              { i: <span className="grid size-[17px] place-items-center rounded-[4px] bg-[#3a8ee6] text-white"><AlignLeft size={11} /></span>, c: '', open: notepad },
              { i: <SquareTerminal size={17} strokeWidth={1.8} />, c: 'text-white/85' }
            ].map((x, k) => (
              <span key={k} className={`relative grid size-8 place-items-center rounded-md ${x.c} ${x.open ? 'bg-white/[0.07]' : ''}`}>
                {x.i}
                {x.open && <span className="absolute bottom-[2px] h-[3px] w-3 rounded-full bg-[#4cc2ff]" />}
              </span>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 pr-6 text-white/90">
            <ChevronUp size={13} />
            <span className="flex items-center gap-2.5"><Wifi size={14} /><Volume2 size={14} /><BatteryFull size={15} /></span>
            <span className="text-right text-[10.5px] leading-[1.25]">9:41 AM<br />12/22/2026</span>
          </div>
        </div>
  )
}

/** voice: 0..1 scroll progress through the dictation scene, or -1 while it is not on screen. */
function Desktop({ notepad, voice, phone }: { notepad: boolean; voice: number; phone: boolean }) {
  const NOTE_K = phone ? 1.9 : 1.15
  const PILL_K = phone ? 2 : 1 // the pill and notch keep their real size on desktop; phones get them larger
  // the taskbar's 5th icon: icons are 32px wide with 4px gaps, centred on 640
  const origin = { x: 676, y: 780 }
  const dictation = useStore((s) => s.settings.dictation)
  const stage = voice < 0.05 ? 'idle' : voice < 0.65 ? 'listening' : voice < 0.78 ? 'transcribing' : 'done'
  const shown = stage === 'listening' ? Math.ceil(((voice - 0.05) / 0.6) * WORDS.length) : WORDS.length
  const pillWords: PillWord[] = WORDS.slice(0, shown).map((text, i, a) => ({ text, final: i < a.length - 2 }))
  const status: PillStatus | undefined =
    stage === 'transcribing' ? { icon: 'spinner', title: 'Transcribing', scramble: true } : stage === 'done' ? { icon: 'check', title: 'Pasted into Notepad', detail: `${WORDS.length} words` } : undefined
  const mic = stage === 'listening'
  useEffect(() => {
    if (!mic) return
    const id = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45)
    }, 50)
    return () => window.clearInterval(id)
  }, [mic])
  const box = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // the notch canvases redraw on timers, so they only run while the laptop is near the screen
  const near = useInView(box, { margin: '200px 0px', initial: true })
  useEffect(() => {
    void useStore.getState().hydrate()
    useStore.setState({ open: false, view: 'usage' })
    const el = box.current
    if (!el) return
    // written straight to the element: the card resizes on every scroll frame, too often to re-render the desktop
    const fit = () => { if (stageRef.current) stageRef.current.style.transform = `scale(${el.clientWidth / SW})` }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden rounded-[1.1cqw] bg-black">
      <div ref={stageRef} className="hovr-stage hero-stage absolute left-0 top-0 origin-top-left" style={{ width: SW, height: SH, transform: 'scale(0.5)' }}>
        <DitherWallpaper />
        <NotepadWindow show={notepad} caret={notepad} origin={origin} k={NOTE_K} fs={phone ? 22 : 16} text={stage === 'done' ? LINE : ''} />
        {near && <Notch />}
        {/* while you talk the notch grows into the dictation notch */}
        {near && notepad && stage !== 'idle' && (
          <div className="absolute left-1/2 top-0 -translate-x-1/2 overflow-hidden rounded-b-[18px] bg-black" style={{ width: 250, height: 34, zoom: PILL_K }}>
            <DictationNotch mode={stage === 'listening' ? 'recording' : stage} look={dictation} reduceMotion={false} />
          </div>
        )}
        {near && notepad && stage !== 'idle' && (
          <div className="absolute bottom-[64px] left-1/2 flex -translate-x-1/2 justify-center" style={{ width: 460, minHeight: 34, zoom: PILL_K }}>
            <DictationPill words={stage === 'listening' ? pillWords : []} status={status} layout={dictation.pillLayout} background={dictation.pillBackground} look={dictation} reduceMotion={false} />
          </div>
        )}
        <Taskbar notepad={notepad} />
      </div>
    </div>
  )
}

/** Hand-drawn arrow shapes, in px of a 1280-wide card (1 unit = 1/12.8 cqw). prev is the last control point, so the head follows the line. */
interface Arrow { w: number; h: number; d: string; prev: [number, number]; end: [number, number] }
export const ARROWS = {
  curl: { w: 140, h: 90, d: 'M22 6C12 38 34 66 116 72', prev: [34, 66], end: [116, 72] },
  down: { w: 100, h: 60, d: 'M6 10C48 -6 92 6 86 46', prev: [92, 6], end: [86, 46] },
  loop: { w: 150, h: 110, d: 'M5 96C40 102 72 86 60 66C50 50 30 64 46 76C62 86 100 52 118 14', prev: [100, 52], end: [118, 14] },
  straight: { w: 200, h: 70, d: 'M10 8Q90 2 168 52', prev: [90, 2], end: [168, 52] },
  // long arrows that run from a note beside the laptop across the screen to the exact thing the note describes
  reach: { w: 320, h: 50, d: 'M10 40C80 50 160 10 262 22', prev: [160, 10], end: [262, 22] },
  far: { w: 420, h: 60, d: 'M10 46C120 60 260 10 372 22', prev: [260, 10], end: [372, 22] }
} satisfies Record<string, Arrow>

export function head({ prev, end }: Arrow) {
  const a = Math.atan2(end[1] - prev[1], end[0] - prev[0]) + Math.PI
  const p = (r: number) => `${(end[0] + 15 * Math.cos(a + r)).toFixed(1)} ${(end[1] + 15 * Math.sin(a + r)).toFixed(1)}`
  return `M${p(0.5)}L${end[0]} ${end[1]}L${p(-0.5)}`
}

interface PhoneArrow { arrow: keyof typeof ARROWS; arrowClass: string; flip?: boolean }
interface NoteProps { show: boolean; text: string; className: string; arrow: keyof typeof ARROWS; arrowClass: string; flip?: boolean; delay?: number; phone?: PhoneArrow }

/**
 * A handwritten note (text) and its self-drawing arrow (svg), each placed on the card by its own class.
 * Arrows stay on the light page and stop at the laptop edge, so one dark ink works.
 */
function NoteLayer({ notes }: { notes: NoteProps[] }) {
  return (
    <div aria-hidden className={`${LAPTOP_BOX} pointer-events-none z-10 [@media(max-aspect-ratio:1.5)]:aspect-[100/65.3]`}>
      {notes.map(({ show, text, className, arrow, arrowClass, flip = false, delay = 0, phone }) => {
        const draw = (extra: number) => ({
          off: { pathLength: 0, opacity: 0 },
          on: { pathLength: 1, opacity: 1, transition: { duration: 0.7, delay: delay + extra, ease: 'easeInOut' as const } }
        })
        // one arrow shape for md+, and a shorter one for phones where the notes sit above and below the laptop
        const svg = (kind: keyof typeof ARROWS, cls: string, mirrored: boolean, vis: string, key: string) => {
          const spec: Arrow = ARROWS[kind]
          return (
            <svg
              key={key}
              viewBox={`0 0 ${spec.w} ${spec.h}`}
              fill="none"
              stroke="#2b2f3a"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ width: `calc(${spec.w} * var(--aw))` }}
              className={`absolute overflow-visible [--aw:0.125cqw] ${phone ? 'max-md:[--aw:0.25cqw]' : 'max-md:[--aw:0.25cqw]'} ${vis} ${cls} ${mirrored ? '-scale-x-100' : ''}`}
            >
              {/* white halo underneath so the dark ink reads on the page and on the dark screen */}
              <motion.path d={spec.d} stroke="#fff" strokeWidth="6" strokeOpacity="0.9" variants={draw(0.3)} />
              <motion.path d={head(spec)} stroke="#fff" strokeWidth="6" strokeOpacity="0.9" variants={draw(0.95)} />
              <motion.path d={spec.d} variants={draw(0.3)} />
              <motion.path d={head(spec)} variants={draw(0.95)} />
            </svg>
          )
        }
        return (
          <motion.div key={text} aria-hidden className="pointer-events-none absolute left-0 top-0" initial={false} animate={show ? 'on' : 'off'}>
            <motion.p
                className={`absolute z-10 w-[22cqw] whitespace-pre-line text-[2.9cqw] leading-[1.05] max-md:w-[70cqw] max-md:text-[13px] text-[#2b2f3a] ${className}`}
                style={{ fontFamily: 'var(--font-hand), cursive' }}
                variants={{ off: { opacity: 0, y: 6 }, on: { opacity: 1, y: 0, transition: { duration: 0.4, delay } } }}
              >
                {text}
              </motion.p>
            {phone ? [svg(arrow, arrowClass, flip, 'max-md:hidden', 'md'), svg(phone.arrow, phone.arrowClass, !!phone.flip, 'md:hidden', 'ph')] : svg(arrow, arrowClass, flip, '', 'one')}
          </motion.div>
        )
      })}
    </div>
  )
}

function Laptop({ notepad, voice, phone }: { notepad: boolean; voice: number; phone: boolean }) {
  return (
    <div className={LAPTOP_BOX}>
      {/* lid: thin even bezel, webcam dot, screen with a radius that follows the bezel */}
      <div className="relative rounded-[1.9cqw] bg-[#0b0b0d] p-[0.8cqw] shadow-[0_0_0_1px_#4a4d54]">
        <span className="absolute left-1/2 top-[0.45cqw] size-[0.45cqw] -translate-x-1/2 rounded-full bg-[#2a2c33]" />
        <div className="relative aspect-[8/5]">
          <Desktop notepad={notepad} voice={voice} phone={phone} />
        </div>
      </div>
      {/* keyboard deck: a slim silver slab, tapered at the ends, with a soft thumb groove */}
      <div className="relative left-1/2 mt-[0.2cqw] h-[2cqw] w-[108%] -translate-x-1/2 overflow-hidden rounded-b-[2.4cqw] rounded-t-[0.3cqw] bg-gradient-to-b from-[#9ea1a8] via-[#7d8087] to-[#5d6066] shadow-[0_1px_0_#43464c]">
        <div className="absolute left-1/2 top-0 h-[0.7cqw] w-[11cqw] -translate-x-1/2 rounded-b-[1cqw] bg-black/25" />
      </div>
      <div className="mx-auto mt-[0.2cqw] h-[2.4cqw] w-[96%] rounded-[50%] bg-black/25 blur-xl" />
    </div>
  )
}

/** The laptop's box inside the card. The notes use the same box, so they stay put against the laptop whatever shape the card takes. */
const LAPTOP_BOX = 'absolute left-1/2 top-[17%] w-[54%] -translate-x-1/2 [container-type:inline-size] max-md:w-[74%] [@media(max-aspect-ratio:1.5)]:top-1/2 [@media(max-aspect-ratio:1.5)]:-translate-y-1/2'

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const smooth = (n: number) => n * n * (3 - 2 * n)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * The hero: a Windows laptop in a light card. From the first scroll the card grows towards the full screen, and by the
 * time it reaches the top it fills it. It then stays pinned while the view eases in on the notch.
 */
export function HeroLaptop() {
  const section = useRef<HTMLElement>(null)
  const still = useReducedMotion()
  const view = useRef({ w: 1280, h: 800 })
  const pin = useRef(800) // page scroll at which the section reaches the top
  const [ready, setReady] = useState(false)
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const read = () => {
      view.current = { w: window.innerWidth, h: window.innerHeight }
      setPhone(window.innerWidth < 768)
      if (section.current) pin.current = Math.max(1, section.current.getBoundingClientRect().top + window.scrollY)
      setReady(true)
    }
    read()
    window.addEventListener('resize', read)
    const ro = new ResizeObserver(read)
    ro.observe(document.body)
    return () => {
      window.removeEventListener('resize', read)
      ro.disconnect()
    }
  }, [])

  const { scrollY } = useScroll()
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] })
  const growRaw = useTransform(scrollY, (y) => smooth(clamp01(y / pin.current)))
  const grow = useSpring(growRaw, { stiffness: 140, damping: 30, mass: 0.4 })
  const zoomRaw = useTransform(scrollYProgress, [0.02, 0.97], [0, 1])
  const zoom = useSpring(zoomRaw, { stiffness: 120, damping: 28, mass: 0.4 })
  // while the card moves, its layers are composited instead of repainted each frame; off at rest so the zoomed UI is drawn sharp
  const settle = useRef(0)
  const moving = () => {
    const el = section.current
    if (!el) return
    el.dataset.moving = ''
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => delete el.dataset.moving, 200)
  }
  useMotionValueEvent(grow, 'change', moving)
  useMotionValueEvent(zoom, 'change', moving)
  // a little push-in while the card grows, then the main move once it is pinned
  const [step, setStep] = useState<'idle' | 'usage' | 'notepad'>('idle')
  const [voice, setVoice] = useState(-1)
  const [open, setOpen] = useState(false) // the usage panel: it closes a beat before Notepad appears, so the two never overlap
  // the usage panel opens once the view starts easing in on the notch; later it closes and Notepad takes the screen
  useMotionValueEvent(zoom, 'change', (v) => {
    const next = v > 0.52 ? 'notepad' : v > 0.1 ? 'usage' : 'idle'
    const panel = v > 0.1 && v <= 0.45
    setStep(next)
    setOpen(panel)
    setVoice(next === 'notepad' ? Math.round(clamp01((v - 0.56) / 0.38) * 50) / 50 : -1)
    if (useStore.getState().open !== panel) useStore.setState({ open: panel })
  })
  // desktop positions in laptop-width units; the max-md ones put the notes above and below the laptop, at a readable size
  const notes: NoteProps[] = [
    { show: step === 'idle', text: 'compact notch,\nalways there', className: 'left-[12.6cqw] top-[-10.6cqw] max-md:left-[-8cqw] max-md:top-[-26cqw]', arrow: 'down', arrowClass: 'left-[37cqw] top-[-10.1cqw] max-md:left-[28.5cqw] max-md:top-[-17cqw]' },
    { show: open, text: 'every limit,\nat a glance', className: 'left-[-24cqw] top-[4cqw] max-md:left-[0cqw] max-md:top-[-17.5cqw]', arrow: 'reach', arrowClass: 'left-[-7.75cqw] top-[6.85cqw]', phone: { arrow: 'curl', arrowClass: 'left-[-4cqw] top-[-8.4cqw]' } },
    { show: open, text: 'all your AI tools,\none panel', className: 'left-[105.5cqw] top-[17cqw] max-md:left-[68cqw] max-md:top-[-20cqw]', arrow: 'reach', arrowClass: 'left-[68.25cqw] top-[19.25cqw]', flip: true, delay: 0.15, phone: { arrow: 'curl', arrowClass: 'left-[69.5cqw] top-[-10cqw]', flip: true } },
    { show: step === 'notepad' && voice < 0.78, text: 'hold Ctrl + Space\nand just talk', className: 'left-[-24cqw] top-[6cqw] max-md:left-[-2cqw] max-md:top-[-25.5cqw]', arrow: 'far', arrowClass: 'left-[-7cqw] top-[0.25cqw]', phone: { arrow: 'curl', arrowClass: 'left-[10.5cqw] top-[-15cqw]' } },
    { show: step === 'notepad' && voice >= 0.05, text: 'your words stream\nright here', className: 'left-[9.9cqw] top-[65.5cqw] max-md:left-[22cqw] max-md:top-[74cqw]', arrow: 'loop', arrowClass: 'left-[30.25cqw] top-[54.4cqw] max-md:left-[15.5cqw] max-md:top-[52.5cqw]', delay: 0.1 },
    { show: step === 'notepad' && voice >= 0.78, text: 'typed right\nwhere you are', className: 'left-[101.8cqw] top-[13cqw] max-md:left-[68cqw] max-md:top-[-16cqw]', arrow: 'far', arrowClass: 'left-[49cqw] top-[14.85cqw]', flip: true, phone: { arrow: 'curl', arrowClass: 'left-[68cqw] top-[-6cqw]', flip: true } }
  ]
  const scale = useTransform([grow, zoom], ([g, z]: number[]) => lerp(1, PUSH, g) * lerp(1, ZOOM / PUSH, smooth(clamp01(z / 0.9))))
  const base = () => {
    const { w, h } = view.current
    const cw = Math.min(1200, w - 40, h * 0.78 * 1.75)
    return { cw, ch: w < 768 ? cw * 0.95 : cw / 1.75 } // phones get a squarer card so the laptop fits
  }
  // a landscape phone is far wider than tall: keep the desktop's 1.6 shape so the laptop and its notes fit the height instead of being cut off
  const fullW = () => (view.current.h < 500 ? Math.min(view.current.w, view.current.h * 1.6) : view.current.w)
  const width = useTransform(grow, (g) => lerp(base().cw, fullW(), g))
  const height = useTransform(grow, (g) => lerp(base().ch, view.current.h, g))
  const radius = useTransform(grow, (g) => lerp(40, 0, g))
  const padTop = useTransform(grow, (g) => lerp(80, 0, g))

  return (
    <section ref={section} className="relative h-[340vh]">
      <motion.div className="sticky top-0 flex h-screen items-start justify-center" style={still || !ready ? { paddingTop: 80, paddingInline: 20 } : { paddingTop: padTop }}>
        <motion.div
          className="hero-card relative aspect-[1.75] overflow-hidden bg-gradient-to-b from-[#f7f7f7] to-[#ffffff] [container-type:inline-size] max-md:aspect-[1/0.95]"
          style={
            still || !ready
              ? { width: 'min(1200px, 100%, calc(78vh * 1.75))', borderRadius: 40 }
              : { width, height, borderRadius: radius }
          }
        >
          <motion.div className="hero-zoom absolute inset-0" style={{ scale: still ? 1 : scale, transformOrigin: PIVOT }}>
            <Laptop notepad={step === 'notepad'} voice={voice} phone={phone} />
            <NoteLayer notes={notes} />
          </motion.div>
        </motion.div>
      </motion.div>
    </section>
  )
}

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { SectionHeading } from '../SectionHeading'
import { Reveal } from '@/components/Reveal'
import { DitherWallpaper } from '../DitherWallpaper'
import { DictationNotch } from '@/hovr/src/components/DictationNotch'
import { DictationPill, type PillStatus, type PillWord } from '@/hovr/src/components/DictationPill'
import { bus } from '@/hovr/src/dictation/ui/levelBus'
import { useStore } from '@/hovr/src/store/appStore'

const LINES = [
  'the plan is to ship the dictation update on Friday',
  'remind me to check the Codex weekly limit before lunch',
  'add a forecast tab and keep the pill as it is'
]
const WORD_MS = 330
const WIDE = 960
const NARROW = 380 // phones get a narrower stage at close to full size, not the desktop one shrunk to a thumbnail
const H = 350

type Stage = 'idle' | 'listening' | 'transcribing' | 'done'

/** The framed stage: wallpaper, the real dictation notch and pill, a believable editor, a hold-to-talk key. */
function VoiceStage() {
  const wrap = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.8)
  const [W, setW] = useState(WIDE)
  const [stage, setStage] = useState<Stage>('idle')
  const [shown, setShown] = useState(0)
  const [typed, setTyped] = useState('')
  const [still, setStill] = useState(false)
  const line = useRef(0)
  const timers = useRef<number[]>([])
  const live = useRef(false)
  const touched = useRef(false)
  const visible = useRef(false)
  const dictation = useStore((s) => s.settings.dictation)
  const reduceSetting = useStore((s) => s.settings.reduceMotion)
  const reduce = reduceSetting || still
  const [words, setWords] = useState(() => LINES[0].split(' '))

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = []
  }
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms))

  useEffect(() => {
    void useStore.getState().hydrate()
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setStill(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const w = window.innerWidth < 640 ? NARROW : WIDE
      setW(w)
      setScale(Math.min(1, el.clientWidth / w))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting))
    io.observe(el)
    return () => {
      ro.disconnect()
      io.disconnect()
    }
  }, [])

  const start = useCallback(() => {
    if (live.current) return
    live.current = true
    clear()
    setTyped('')
    setShown(0)
    setStage('listening')
  }, [])

  const release = useCallback(() => {
    if (!live.current) return
    live.current = false
    clear()
    const text = LINES[line.current % LINES.length]
    setStage('transcribing')
    later(() => {
      setStage('done')
      setTyped(text)
      line.current++
      setWords(LINES[line.current % LINES.length].split(' '))
    }, 900)
    later(() => setStage('idle'), 2600)
  }, [])

  // words arrive while the key is held; the mic level is a fake wave
  useEffect(() => {
    if (stage !== 'listening') return
    const id = window.setInterval(() => setShown((n) => Math.min(n + 1, words.length)), WORD_MS)
    const lv = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.45)
    }, 80)
    return () => {
      window.clearInterval(id)
      window.clearInterval(lv)
    }
  }, [stage, words.length])

  // plays itself until someone uses the key (not at all with reduced motion)
  useEffect(() => {
    if (reduce) return
    let off = false
    const hold = 700 + words.length * WORD_MS + 500
    let again = 0 // its own timer: start() and release() clear the shared ones
    const loop = () => {
      if (off || touched.current) return
      if (visible.current) {
        start()
        later(() => !touched.current && release(), hold)
      }
      again = window.setTimeout(loop, hold + 3600)
    }
    again = window.setTimeout(loop, 900)
    return () => {
      off = true
      window.clearTimeout(again)
      clear()
      live.current = false
      setStage('idle')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!visible.current || !e.ctrlKey || e.code !== 'Space' || e.repeat) return
      e.preventDefault()
      touched.current = true
      start()
    }
    const up = (e: KeyboardEvent) => (e.code === 'Space' || e.key === 'Control') && release()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      clear()
    }
  }, [start, release])

  const pillWords: PillWord[] = words.slice(0, shown).map((text, i, a) => ({ text, final: i < a.length - 2 }))
  const status: PillStatus | undefined =
    stage === 'transcribing' ? { icon: 'spinner', title: 'Transcribing', scramble: true } : stage === 'done' ? { icon: 'check', title: 'Typed' } : undefined

  // reduced motion: nothing moves, the pill shows the finished text
  const text = reduce ? LINES[0] : typed
  const staticWords: PillWord[] = LINES[0].split(' ').map((t) => ({ text: t, final: true }))
  const notchMode = stage === 'idle' ? null : stage === 'listening' ? 'recording' : stage

  return (
    <div ref={wrap} className="relative mx-auto w-full max-w-[960px]" style={{ height: H * scale }}>
      <div className="absolute inset-0 overflow-hidden rounded-[28px] bg-black">
        <DitherWallpaper />
        <div className="hovr-stage absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
          {/* the notch grows into the dictation notch while you talk */}
          <div className="absolute left-1/2 top-0 -translate-x-1/2 overflow-hidden rounded-b-[18px] bg-black" style={{ width: 250, height: 34 }}>
            {notchMode && <DictationNotch mode={notchMode} look={dictation} reduceMotion={reduce} />}
          </div>
          <div className="absolute left-1/2 flex -translate-x-1/2 justify-center" style={{ top: 52, width: 360, minHeight: 34 }}>
            {reduce ? (
              <DictationPill words={staticWords} status={{ icon: 'check', title: 'Typed' }} layout={dictation.pillLayout} background={dictation.pillBackground} look={dictation} reduceMotion />
            ) : (
              stage !== 'idle' && (
                <DictationPill words={stage === 'listening' ? pillWords : []} status={status} layout={dictation.pillLayout} background={dictation.pillBackground} look={dictation} reduceMotion={reduce} />
              )
            )}
          </div>

          {/* just the words landing in a text box */}
          <div className="absolute left-1/2 top-[100px] min-h-[120px] w-[620px] -translate-x-1/2 rounded-2xl bg-[#101013]/85 p-6 shadow-[0_20px_60px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 backdrop-blur-md text-[21px] leading-snug max-sm:w-[348px] max-sm:p-5 max-sm:text-[19px] text-white/90">
            {text || <span className="text-white/25">Hold the key and talk.</span>}
            {stage === 'listening' && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-white/70" />}
          </div>

          <div className="absolute inset-x-0 top-[254px] flex justify-center">
            <button
              type="button"
              aria-label="Hold to talk"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                touched.current = true
                start()
              }}
              onPointerUp={release}
              onPointerCancel={release}
              className={`relative flex touch-none select-none items-center gap-2.5 rounded-full before:absolute before:-inset-4 before:content-[''] py-2 pl-3 pr-5 text-[14px] font-medium text-white backdrop-blur-md transition-all ${stage === 'listening' ? 'bg-black/80 ring-1 ring-inset ring-white/80 shadow-[0_0_32px_rgba(255,255,255,0.3)]' : 'bg-black/70 ring-1 ring-inset ring-white/15 hover:ring-white/30'}`}
            >
              {['Ctrl', 'Space'].map((k, i) => (
                <span key={k} className="flex items-center gap-2.5">
                  {i > 0 && <span className="text-white/40">+</span>}
                  <kbd className={`rounded-[8px]! px-3! py-1! font-sans text-[12.5px]! font-semibold transition-all ${stage === 'listening' ? 'translate-y-[2px] bg-[linear-gradient(#fff,#cfcfd4)]! text-[#000] shadow-[0_0_0_#000,inset_0_1px_0_rgba(255,255,255,0.6)]' : 'bg-[linear-gradient(#3f3f43,#27272a)]! text-[#fff] shadow-[0_3px_0_#050507,inset_0_1px_0_rgba(255,255,255,0.18)]'}`}>{k}</kbd>
                </span>
              ))}
              <span className={`ml-1 ${stage === 'listening' ? 'text-white' : 'text-white/60'}`}>{stage === 'listening' ? 'release to type' : 'hold to talk'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function VoiceSection() {
    useEffect(() => {
    if (!useStore.getState().hydrated) void useStore.getState().hydrate()
  }, [])
  return (
    <section className="relative mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 py-6 md:py-8">
<div className="sc rounded-[30px] bg-white/[0.03] px-5 py-7 sm:px-8 md:px-8 md:py-8">
      <SectionHeading title="Talk instead of typing." text="Hold Ctrl + Space, speak, let go. Your words are typed into any app." align="center" />

      <Reveal className="mt-6" delay={0.05}>
        <VoiceStage />
      </Reveal>

      <Reveal delay={0.1}>
        <p className="mb-9 mt-5 text-center text-[16px] font-semibold tracking-[-0.01em] text-white">
          <span className="relative inline-block">
            Pick a model.
            <span aria-hidden className="pointer-events-none absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap font-normal text-white/70">
              <svg width="46" height="30" viewBox="0 0 46 30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute -left-[44px] top-0">
                <path d="M40 26 C 24 28, 10 20, 12 4" />
                <path d="M5 11 L12 3 L19 10" />
              </svg>
              <span className="absolute left-[8px] top-[8px] text-[20px] leading-none max-md:w-[150px] max-md:whitespace-normal max-md:leading-[1.05]" style={{ fontFamily: 'var(--font-hand)' }}>
                NVIDIA Parakeet, OpenAI Whisper, from Hugging Face
              </span>
            </span>
          </span>{' '}
          <span className="max-md:mt-[78px] max-md:block">Teach it your words. <span className="font-normal text-white/50">Audio never leaves your PC.</span></span>
        </p>
      </Reveal>
    </div>
</section>
  )
}

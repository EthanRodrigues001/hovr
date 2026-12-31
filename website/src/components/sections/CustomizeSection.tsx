'use client'

import { motion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SectionHeading } from '../SectionHeading'
import { DitherWallpaper } from '../DitherWallpaper'
import { Reveal } from '../Reveal'
import { useLive } from '../useInView'
import { CollapsedPill, useChips } from '@/hovr/src/components/Notch'
import { DICT_NOTCH, DictationNotch } from '@/hovr/src/components/DictationNotch'
import { IdleBackground } from '@/hovr/src/components/IdleBackground'
import { MiniNotch } from '@/hovr/src/components/settings/GeneralTab'
import { useFakeVoice, useReplayWords } from '@/hovr/src/components/settings/AppearanceTab'
import { DictationPill, type PillStatus } from '@/hovr/src/components/DictationPill'
import { Segmented } from '@/hovr/src/components/ui'
import { useStore } from '@/hovr/src/store/appStore'
import { ACCENT_HEX } from '@/hovr/src/dictation/ui/palette'
import type { CollapsedStyle, NotchShape, Settings } from '@/hovr/shared/types'
import type { Accent, Background, NotchAnimation } from '@/hovr/shared/dictation/settings'
import '@/hovr/src/styles/settingsGeneral.css'
import '@/hovr/src/styles/settingsAppearance.css'

const STYLES: Array<{ value: CollapsedStyle; label: string }> = [
  { value: 'chips', label: 'Percentages' },
  { value: 'compact', label: 'Compact' },
  { value: 'edge', label: 'Edge glow' },
  { value: 'mini', label: 'Mini' }
]
const SHAPES: Array<{ value: NotchShape; label: string }> = [
  { value: 'notch', label: 'Notch' },
  { value: 'island', label: 'Dynamic Island' }
]
const ACCENTS = Object.keys(ACCENT_HEX) as Accent[]
const ANIMS: Array<{ value: NotchAnimation; label: string }> = [
  { value: 'bolt', label: 'Bolt' },
  { value: 'arc', label: 'Arc' },
  { value: 'silk', label: 'Silk' },
  { value: 'strands', label: 'Strands' },
  { value: 'dotscope', label: 'Dot scope' }
]
const BGS: Array<{ value: Background; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'contours', label: 'Contours' },
  { value: 'contoursFine', label: 'Fine' },
  { value: 'ripples', label: 'Ripples' }
]
type Dictation = Settings['dictation']
type Phase = 'recording' | 'transcribing' | 'done'
const PHASES: Array<{ phase: Phase; ms: number }> = [
  { phase: 'recording', ms: 6000 },
  { phase: 'transcribing', ms: 1800 },
  { phase: 'done', ms: 2200 }
]
const STATUS: Record<Phase, PillStatus | undefined> = {
  recording: undefined,
  transcribing: { icon: 'spinner', title: 'Transcribing', scramble: true },
  done: { icon: 'check', title: 'Typed', detail: '14 words' }
}

/** Cycles recording → transcribing → done, as the real dictation does. Each lap the sample sentence starts again. */
function usePhase(restart: unknown, live: boolean): { phase: Phase; lap: number } {
  const [i, setI] = useState(0)
  const [lap, setLap] = useState(0)
  // picking a style or colour jumps back to recording, so the change is shown right away
  const [shownFor, setShownFor] = useState(restart)
  if (shownFor !== restart) {
    setShownFor(restart)
    setI(0)
    setLap((n) => n + 1)
  }
  useEffect(() => {
    if (!live) return
    const id = window.setTimeout(() => {
      if (i === PHASES.length - 1) setLap((n) => n + 1)
      setI((n) => (n + 1) % PHASES.length)
    }, PHASES[i].ms)
    return () => window.clearTimeout(id)
  }, [i, restart, live])
  return { phase: PHASES[i].phase, lap }
}

/** A control on a small dark rail (the app's own controls are light-on-dark), kept compact. */
function Rail({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // the app's Segmented has no label prop, so name its radiogroup from here
  useEffect(() => {
    ref.current?.querySelector('[role=radiogroup]')?.setAttribute('aria-label', label)
  }, [label])
  return <div ref={ref} className="keep-dark max-w-full rounded-[11px] bg-[#0d0d0f] p-[3px] [&_.seg]:!whitespace-nowrap [&_.seg]:!px-2.5 [&_.seg]:!py-1 [&_.seg]:!text-[12px] max-sm:[&_.seg]:!min-h-10 max-sm:[&_.seg]:!px-3 max-sm:[&_.segmented]:flex-wrap max-sm:[&_.segmented]:justify-center">{children}</div>
}

/** One setting shared by both notches: label above, control below. */
function Common({ label, hint, name, children }: { label: string; hint: string; name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 py-3 lg:border-r lg:border-foreground/10 lg:last:border-r-0">
      <span className="text-[13px] font-medium text-foreground/60">
        {label} <span className="font-normal text-foreground/60">· {hint}</span>
      </span>
      <Rail label={name}>{children}</Rail>
    </div>
  )
}

/** The talking demo. Mounted only while on screen, so its timers, voice feed and canvas stop when scrolled away. */
function DictationStage({ d, settings, live }: { d: Dictation; settings: Settings; live: boolean }) {
  useFakeVoice()
  const { phase, lap } = usePhase(`${d.notchAnimation}${d.accent}`, live)
  const words = useReplayWords(lap)
  return (
    <>
      <div className="absolute inset-x-0 top-0 h-[34px]">
        <MiniNotch width={DICT_NOTCH.width} height={DICT_NOTCH.height}>
          <DictationNotch mode={phase} look={d} reduceMotion={settings.reduceMotion || !live} />
        </MiniNotch>
      </div>
      <div className={`hovr-stage absolute inset-x-0 flex origin-top scale-[0.85] justify-center transition-[top] duration-300 ${settings.notchShape === 'island' ? 'top-[54px]' : 'top-[42px]'}`}>
        <motion.div key={phase} initial={{ opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
          <DictationPill words={phase === 'recording' ? words : []} status={STATUS[phase]} layout={d.pillLayout} background={d.pillBackground} look={d} reduceMotion={settings.reduceMotion} />
        </motion.div>
      </div>
    </>
  )
}

/** Switch the real notch's look: closed pill, shape, voice colour, animation and backgrounds, live. */
export function CustomizeSection() {
  const settings = useStore((s) => s.settings)
  const [notchW, setNotchW] = useState(96)
  const chips = useChips()
  const d = settings.dictation
  const set = (patch: Partial<typeof settings>) => useStore.setState({ settings: { ...settings, ...patch } })
  const setLook = (patch: Partial<typeof d>) => set({ dictation: { ...d, ...patch } })
  const { ref, inView, live } = useLive<HTMLElement>()
  useEffect(() => {
    if (!useStore.getState().hydrated) void useStore.getState().hydrate()
  }, [])

  return (
    <section ref={ref} className="relative mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 py-6 md:py-8">
      <div className="sc rounded-[30px] bg-white/[0.03] px-5 py-6 sm:px-8 md:px-10 md:py-7">
        <SectionHeading title="Your notch, your way." text="Left is your everyday notch, right is dictation. Each control below says which one it changes." align="center" />

        {/* `.root` + `.lk` give the app's own shape rules; position is reset so it sits in the page */}
        <Reveal delay={0.1} className="mt-4">
          <div className={`root lk ${settings.notchShape === 'island' ? 'island' : ''}`} style={{ position: 'relative', inset: 'auto', pointerEvents: 'auto' }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col items-center gap-3">
                <div className="gn-art !relative !h-[112px] !w-full !overflow-hidden !rounded-[22px] !border-0 !shadow-none">
                  <DitherWallpaper />
                  <div className="absolute inset-x-0 top-0 h-[34px] [&_.idle-bg]:![mask-image:none] [&_.idle-bg]:![-webkit-mask-image:none]">
                    <MiniNotch width={notchW}>
                      {/* the app fades this to nothing past ~80% of 320px, which hides it in the narrow Mini/Compact pills */}
                      <IdleBackground kind={d.baseBackground} look={d} reduceMotion={settings.reduceMotion || !live} />
                      <CollapsedPill chips={chips} style={settings.collapsedStyle} onWidth={setNotchW} />
                    </MiniNotch>
                  </div>
                  <span className="absolute inset-x-0 bottom-2 text-center text-[12px] font-medium text-[#fff] [text-shadow:0_1px_6px_#0009]">Idle · style and background</span>
                </div>
                <Rail label="Idle style">
                  <Segmented<CollapsedStyle> value={settings.collapsedStyle} onChange={(collapsedStyle) => set({ collapsedStyle })} options={STYLES} />
                </Rail>
              </div>
              <div className="flex flex-col items-center gap-3">
                <div className="gn-art !relative !h-[112px] !w-full !overflow-hidden !rounded-[22px] !border-0 !shadow-none">
                  <DitherWallpaper />
                  {inView && <DictationStage d={d} settings={settings} live={live} />}
                  <span className="absolute inset-x-0 bottom-2 text-center text-[12px] font-medium text-[#fff] [text-shadow:0_1px_6px_#0009]">While you talk · animation, colour, background</span>
                </div>
                <Rail label="Dictation animation">
                  <Segmented<NotchAnimation> value={d.notchAnimation} onChange={(notchAnimation) => setLook({ notchAnimation })} options={ANIMS} />
                </Rail>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.15} className="mt-3 border-t border-foreground/10">
          <div className="grid lg:grid-cols-3">
            <Common label="Shape" hint="both" name="Notch shape">
              <Segmented<NotchShape> value={settings.notchShape} onChange={(notchShape) => set({ notchShape })} options={SHAPES} />
            </Common>
            <Common label="Colour" hint="while you talk, and tints backgrounds" name="Accent colour">
              <div role="group" aria-label="Accent colour" className="flex gap-2 px-2.5 py-1.5">
                {ACCENTS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    title={a}
                    aria-label={a}
                    aria-pressed={d.accent === a}
                    onClick={() => setLook({ accent: a })}
                    className={`relative size-[18px] rounded-full transition-transform before:absolute before:-inset-2.5 before:content-[''] hover:scale-110 max-sm:size-[22px] ${d.accent === a ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}
                    style={{ background: ACCENT_HEX[a] }}
                  />
                ))}
              </div>
            </Common>
            <Common label="Background" hint="idle and while you talk" name="Background">
              <Segmented<Background> value={d.baseBackground} onChange={(bg) => setLook({ baseBackground: bg, notchBackground: bg, pillBackground: bg })} options={BGS} />
            </Common>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

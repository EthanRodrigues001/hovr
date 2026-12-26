'use client'

import { ArrowRight } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { BackReset } from '@/hovr/src/components/BackReset'
import { Logo } from '@/hovr/src/components/Logo'
import { CollapsedPill, useChips } from '@/hovr/src/components/Notch'
import { useStore } from '@/hovr/src/store/appStore'
import type { LimitBack, ProviderId } from '@/hovr/shared/usage'
import { Reveal } from '../Reveal'
import { SectionHeading } from '../SectionHeading'
import { useLive } from '../useInView'

/** Cycles through `values` on a timer, so a step can replay its moment without touching the shared notch store. */
function useLoop<T>(values: readonly T[], ms: number, live: boolean): T {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => setI((n) => (n + 1) % values.length), ms)
    return () => window.clearInterval(id)
  }, [values.length, ms, live])
  return values[i]
}

/** The app's real closed notch (rings and numbers), with `left` overriding what each tool shows. */
function RealPill({ left }: { left: Partial<Record<ProviderId, number>> }) {
  const chips = useChips()
    .filter((c) => c.status.id in left)
    .map((c) => ({ ...c, remaining: left[c.status.id as ProviderId] ?? c.remaining }))
  return (
    <div className="hovr-stage inline-flex h-[44px] min-w-[228px] items-center justify-center rounded-[22px] bg-black px-3" style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      <CollapsedPill chips={chips} style="chips" />
    </div>
  )
}

const CALM = { claude: 62, codex: 69, antigravity: 88 } as const

function Calm(_: { live: boolean }) {
  return <RealPill left={CALM} />
}

function Low({ live }: { live: boolean }) {
  const claude = useLoop([62, 28, 9, 9], 1600, live)
  // the note hangs off the pill itself, so its arrow stays on the red ring at any column width
  return (
    <div className="relative">
      <RealPill left={{ ...CALM, claude }} />
      <Turns />
    </div>
  )
}

/** A Windows notification, the way the app sends it (title and body are the app's own wording). */
function Alert(_: { live: boolean }) {
  return (
    <motion.div
      className="keep-dark w-[232px] rounded-lg border border-black/10 bg-[#2b2b2b] p-3 text-left shadow-[0_8px_24px_rgba(0,0,0,0.25)]"
      style={{ fontFamily: '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif' }}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex items-center gap-2 text-[12px] text-white/65">
        <Logo size={14} />
        HOVR
        <span className="ml-auto flex items-center gap-3 text-white/45">
          <span className="text-[15px] leading-none">···</span>
          <span className="text-[14px] leading-none">✕</span>
        </span>
      </div>
      <p className="mt-2 text-[14px] font-semibold leading-tight text-white">Claude Code may run out</p>
      <p className="mt-0.5 text-[13px] leading-snug text-white/70">At this pace it runs out around 3:40 PM, before it resets.</p>
    </motion.div>
  )
}

/** The app's real "limit reset" notch, replayed. */
function Reset({ live }: { live: boolean }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => setN((x) => x + 1), 5200)
    return () => window.clearInterval(id)
  }, [live])
  return (
    <div className="hovr-stage rounded-[24px] bg-black" style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      <BackReset key={n} back={{ provider: 'claude', from: 0, remaining: 100 } as LimitBack} />
    </div>
  )
}

/** Handwritten note under the pill, its arrow stopping just short of the red ring. */
function Turns() {
  return (
    <div aria-hidden className="pointer-events-none absolute left-0 top-[42px] text-foreground/70">
      <svg width="64" height="38" viewBox="0 0 64 38" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-[34px] top-0">
        <path d="M44 34 C 26 34, 14 24, 12 6" />
        <path d="M5 13 L12 4 L19 12" />
      </svg>
      <span className="absolute left-[66px] top-[16px] whitespace-nowrap text-[22px] leading-none" style={{ fontFamily: 'var(--font-hand)' }}>
        turns red
      </span>
    </div>
  )
}

const STEPS = [
  { title: 'Rings stay calm', text: 'One ring per tool, always on top of the screen, showing what is left.', Visual: Calm },
  { title: 'A limit runs low', text: 'The ring drains and its number turns red, well before you hit the wall.', Visual: Low },
  { title: 'An alert pops up', text: 'You hear about it with time to spare, with the pace and the reset time.', Visual: Alert },
  { title: 'It resets. You see it.', text: 'The notch announces the moment a limit is back, then goes quiet again.', Visual: Reset }
]

/** The closed notch's four moments as a numbered row, each with the real UI above it. */
export function ClosedSection() {
  const { ref, live } = useLive<HTMLElement>()
  useEffect(() => {
    if (!useStore.getState().hydrated) void useStore.getState().hydrate()
  }, [])
  return (
    <section ref={ref} className="relative mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 py-6 md:py-8">
      <div className="sc rounded-[30px] bg-white/[0.03] px-5 py-10 md:px-10 md:py-12 xl:px-6">
        <SectionHeading title="Keeps working when the notch is closed." text="Rings drain and the number turns red, an alert pops up, and you see the moment a limit is back." align="center" />

        <div className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map(({ title, text, Visual }, i) => (
            <Reveal key={title} delay={i * 0.08} className="relative flex flex-col items-center text-center">
              <span className="flex size-9 items-center justify-center rounded-full bg-foreground/[0.07] text-[15px] font-semibold text-foreground">{i + 1}</span>
              <div className="flex relative mt-3 h-[128px] w-full items-center justify-center">
                <Visual live={live} />
              </div>
              <h3 className="mt-2 text-[20px] font-semibold tracking-[-0.03em] text-foreground">{title}</h3>
              <p className="mt-2 max-w-[250px] text-[15px] leading-snug text-foreground/60">{text}</p>
              {i < STEPS.length - 1 && <ArrowRight aria-hidden size={20} strokeWidth={1.75} className="absolute -right-[22px] top-[97px] hidden text-foreground/55 xl:block" />}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

'use client'

import { motion, useInView, useReducedMotion } from 'motion/react'
import { useRef } from 'react'
import { ProviderLogo } from '@/hovr/src/components/ProviderLogo'
import type { ProviderId } from '@/hovr/shared/usage'
import { HeroMark } from './HeroMark'

const STACK: ProviderId[] = ['claude', 'codex', 'cursor', 'antigravity', 'grok', 'opencode']

const spring = { type: 'spring', stiffness: 260, damping: 18, mass: 0.9 } as const
/** CSS entrance (.rise in globals.css): it plays before any JavaScript loads, so the headline is never blank. */
const rise = (i: number) => ({ style: { '--d': `${0.1 + i * 0.08}s` } as React.CSSProperties })

/** "One [mark] notch." The HOVR mark drops in with a spring, then floats; hover tips it. */
export function HeroTitle() {
  const still = useReducedMotion()
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref)
  return (
    <h1 className="mx-auto max-w-[900px] text-balance text-[clamp(2.25rem,5.6vw,4rem)] font-semibold leading-[1.1] tracking-[-0.035em]">
      <span className="inline-block rise" {...rise(0)}>
        One
      </span>{' '}
      <motion.span
        className="inline-block cursor-default align-[-0.1em]"
        initial={still ? false : { opacity: 0, y: -36, scale: 0.5, rotate: -14 }}
        animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
        transition={{ ...spring, delay: 0.35 }}
        whileHover={still ? undefined : { rotate: -8, scale: 1.1, transition: { type: 'spring', stiffness: 400, damping: 12 } }}
      >
        <motion.span ref={ref} className="block" animate={still || !inView ? undefined : { y: [0, -4, 0], rotate: [0, 1.5, 0] }} transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}>
          <HeroMark size="0.95em" />
        </motion.span>
      </motion.span>{' '}
      <span className="inline-block rise" {...rise(2)}>
        notch.
      </span>
      <br />
      <span className="inline-block rise" {...rise(4)}>
        Track
      </span>{' '}
      <span className="rise inline-flex items-center -space-x-[0.14em] align-[0.02em]" {...rise(5)}>
        {STACK.map((id, i) => (
          <span
            key={id}
            className="group relative grid size-[0.68em] cursor-default place-items-center rounded-full transition-transform duration-200 ease-out hover:z-10 hover:-translate-y-[0.08em] hover:scale-[1.15] [&_svg]:size-[60%]"
          >
            <span
              aria-hidden
              className={`absolute inset-0 rounded-full bg-[#1f1f22] transition-[mask-image] ${i < STACK.length - 1 ? '[mask-image:radial-gradient(circle_at_calc(50%+0.54em)_50%,transparent_0.4em,#000_0.405em)] group-hover:[mask-image:none]' : ''}`}
            />
            <span className="relative z-[1] grid size-full place-items-center"><ProviderLogo id={id} size={20} /></span>
          </span>
        ))}
      </span>{' '}
      <span className="inline-block rise" {...rise(5)}>
        your AI limits.
      </span>{' '}
      <span className="inline-block rise" {...rise(5)}>
        Type with your voice.
      </span>
    </h1>
  )
}

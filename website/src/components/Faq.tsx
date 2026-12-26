'use client'

import { motion } from 'motion/react'
import { useState, type MouseEvent } from 'react'

/** Accordion: the answer opens on a grid-rows transition (smooth height without measuring) and the plus turns into a cross on a spring. */
export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(null)
  // Switching items closes one panel while another opens; keep the tapped row under the finger while the heights animate.
  const toggle = (i: number, e: MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget, top = el.getBoundingClientRect().top, end = performance.now() + 450
    setOpen(open === i ? null : i)
    const hold = () => {
      window.scrollBy(0, el.getBoundingClientRect().top - top)
      if (performance.now() < end) requestAnimationFrame(hold)
    }
    if (open !== null && open < i) requestAnimationFrame(hold)
  }
  return (
    <div className="divide-y divide-foreground/[0.05] overflow-hidden rounded-[22px] bg-white/[0.03]">
      {items.map(({ q, a }, i) => {
        const on = open === i
        return (
          <div key={q} className="px-5">
            <button type="button" aria-expanded={on} aria-controls={`faq-${i}`} onClick={(e) => toggle(i, e)} className="flex w-full items-center justify-between gap-4 py-3 text-left text-[14px] font-medium">
              {q}
              <motion.span aria-hidden className="text-xl leading-none text-foreground/60" animate={{ rotate: on ? 45 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
                +
              </motion.span>
            </button>
            <div id={`faq-${i}`} inert={!on} className={`grid transition-[grid-template-rows,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${on ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
              <div className="overflow-hidden">
                <p className="max-w-[600px] pb-3.5 text-[14px] leading-[1.55] text-foreground/60">{a}</p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

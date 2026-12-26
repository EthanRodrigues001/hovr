'use client'

import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/**
 * The real notch components all read one shared store, so only one stage may run at a time.
 * Children mount while the section covers the middle of the screen and unmount (each section hands the store back)
 * when it leaves. While unmounted, a card-shaped shell of the same height holds the place, so a fast scroll shows a calm card and not a hole,
 * and the content fades in over it. The shell and the sections share one width and padding.
 */
/** `heights` = measured section height at <480, <700, <960, <1280 and wider screens; it sizes the shell until the real height is known, so the page never jumps. */
export function Gate({ id, children, heights }: { id?: string; children: React.ReactNode; heights: [number, number, number, number, number] }) {
  const box = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | null>(null)
  const [on, setOn] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: '-30% 0px -30% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // remember the real height while mounted, so the shell matches it when the section is away
  useEffect(() => {
    const el = box.current
    if (!el || !on) return
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [on])

  return (
    <div
      ref={box}
      id={id}
      className={`gate scroll-mt-24${on || height ? '' : ' gate-off'}`}
      style={{ ...(on ? null : height ? { minHeight: height } : null), '--g0': `${heights[0]}px`, '--g1': `${heights[1]}px`, '--g2': `${heights[2]}px`, '--g3': `${heights[3]}px`, '--g4': `${heights[4]}px` } as React.CSSProperties}
    >
      {on ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          {children}
        </motion.div>
      ) : (
        <div aria-hidden className="mx-auto w-full max-w-[1120px] px-5 py-6 md:py-8">
          <div className="sc gate-card rounded-[30px] bg-white/[0.03]" style={height ? { height: Math.max(0, height - 64) } : undefined} />
        </div>
      )}
    </div>
  )
}

'use client'

import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/**
 * One shared, rAF-throttled scroll check reveals every waiting element whose top is above the lower edge of the screen.
 * Unlike an IntersectionObserver, an element scrolled past in a single frame is still revealed, so a fast scroll never leaves a hole.
 */
interface Waiting { el: HTMLElement; show: () => void }
const waiting = new Set<Waiting>()
let queued = false
let attached = false

function check() {
  queued = false
  const edge = window.innerHeight * 0.94
  for (const w of waiting) {
    if (w.el.getBoundingClientRect().top < edge) {
      waiting.delete(w)
      w.show()
    }
  }
  if (waiting.size === 0) detach()
}
function onScroll() {
  if (queued) return
  queued = true
  requestAnimationFrame(check)
}
function attach() {
  if (attached) return
  attached = true
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
}
function detach() {
  attached = false
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
}

const EASE = [0.22, 1, 0.36, 1] as const
const HIDDEN = { opacity: 0, y: 16 }
const SHOWN = { opacity: 1, y: 0 }

/** Fades and lifts its children in once, the first time they come up the screen. */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  const reduce = useReducedMotion()

  useEffect(() => {
    const el = ref.current
    if (!el || reduce) return
    const item = { el, show: () => setShown(true) }
    waiting.add(item)
    attach()
    onScroll()
    return () => {
      waiting.delete(item)
      if (waiting.size === 0) detach()
    }
  }, [reduce])

  return (
    <motion.div ref={ref} className={className} initial={false} animate={shown || reduce ? SHOWN : HIDDEN} transition={{ duration: 0.75, delay, ease: EASE }}>
      {children}
    </motion.div>
  )
}

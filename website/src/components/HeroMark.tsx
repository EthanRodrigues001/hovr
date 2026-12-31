'use client'

import { motion, useInView, useReducedMotion } from 'motion/react'
import { useId, useRef } from 'react'
import { MARK } from '@/hovr/src/lib/markShapes'

const { BODY_PATH, FACE_PATH, NOTCH, VIEW, CANVAS } = MARK
// Same path commands as NOTCH.d so the shapes morph: open notch, then a shallow pill, then gone.
const OPEN = 'M298 346V348C308 348 316 350.5 316 361V378Q316 390 328 390H428Q440 390 440 378V361C440 350.5 448 348 458 348V346Z'
const PILL = 'M298 346V348C308 348 316 350.5 316 359V360Q316 370 326 370H430Q440 370 440 360V359C440 350.5 448 348 458 348V346Z'
const GONE = 'M298 346V346C308 346 316 346 316 346V346Q316 346 328 346H428Q440 346 440 346V346C440 346 448 346 458 346V346Z'

/** The HOVR mark without the limit rings, so it fits both halves of the product. The notch opens, shrinks to a pill, then closes. */
export function HeroMark({ size = '1em' }: { size?: number | string }) {
  const id = `hm-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const ref = useRef<SVGSVGElement>(null)
  const inView = useInView(ref)
  const still = useReducedMotion() || !inView // the loop only runs while the hero is on screen
  return (
    <svg ref={ref} width={size} height={size} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.size} ${VIEW.size}`} fill="none" aria-hidden focusable="false">
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={CANVAS.w} height={CANVAS.h}>
          <path d={BODY_PATH} fill="#fff" />
          <path d={FACE_PATH} fill="#000" />
          <g transform={`matrix(1 0 ${NOTCH.lean} 1 ${-NOTCH.lean * NOTCH.top} 0)`}>
            <motion.path
              fill="#fff"
              initial={{ d: OPEN }}
              animate={still ? { d: OPEN } : { d: [OPEN, OPEN, PILL, PILL, GONE, GONE, OPEN] }}
              transition={{ duration: 6.4, times: [0, 0.18, 0.32, 0.5, 0.64, 0.84, 1], ease: 'easeInOut', repeat: Infinity, delay: 0.6 }}
            />
          </g>
        </mask>
      </defs>
      <rect width={CANVAS.w} height={CANVAS.h} fill="currentColor" mask={`url(#${id})`} />
    </svg>
  )
}

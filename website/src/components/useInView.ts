import { useInView, useReducedMotion } from 'motion/react'
import { useRef } from 'react'

/** Ref for a demo's wrapper plus `live`: true only while it is on screen and motion is allowed. */
export function useLive<T extends Element>() {
  const ref = useRef<T>(null)
  const inView = useInView(ref, { margin: '120px 0px' })
  const reduce = useReducedMotion()
  return { ref, inView, live: inView && !reduce }
}

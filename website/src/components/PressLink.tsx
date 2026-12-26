'use client'

import { motion } from 'motion/react'

const SPRING = { type: 'spring', stiffness: 520, damping: 30, mass: 0.7 } as const

/** A link that lifts a touch on hover and presses in on tap, on a spring (transform only). */
export function PressLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <motion.a href={href} className={className} whileHover={{ scale: 1.035 }} whileTap={{ scale: 0.96 }} transition={SPRING}>
      {children}
    </motion.a>
  )
}

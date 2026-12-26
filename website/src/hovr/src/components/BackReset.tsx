/**
 * "It's back": a limit that was nearly empty has reset. The closed notch grows and fills from what was left
 * to what there is now: a ring with a number, or the tool's own logo.
 */
import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useState, type CSSProperties } from 'react'
import type { ResetStyle } from '../../shared/types'
import type { LimitBack } from '../../shared/usage'
import { PROVIDER_META } from '../lib/providers'
import { useStore } from '../store/appStore'
import { ProviderLogo } from './ProviderLogo'

export const BACK_SIZE: Record<ResetStyle, { width: number; height: number }> = { ring: { width: 230, height: 48 }, logo: { width: 216, height: 34 } }
export const BACK_MS = 4500
const R = 14.5
const C = 2 * Math.PI * R

export function BackReset({ back: { provider, from, remaining } }: { back: LimitBack }) {
  const setting = useStore((s) => s.settings.reduceMotion)
  const system = useReducedMotion()
  const still = setting || system === true
  const [pct, setPct] = useState(still ? remaining : from)
  useEffect(() => {
    if (still) return setPct(remaining)
    const run = animate(from, remaining, { delay: 0.6, duration: 1.2, ease: 'easeOut', onUpdate: setPct })
    return () => run.stop()
  }, [from, remaining, still])
  const { short, accent } = PROVIDER_META[provider]
  const done = !still && pct >= remaining
  const style = useStore((s) => s.settings.resetStyle)
  const frame = {
    style: { width: BACK_SIZE[style].width, height: BACK_SIZE[style].height, '--accent': accent } as CSSProperties,
    role: 'status',
    'aria-label': `${short} limit reset, ${Math.round(remaining)}% left`
  }
  if (style === 'logo')
    return (
      <div className="back is-logo" {...frame}>
        <span className={`back-logo ${done ? 'is-done' : ''}`} aria-hidden>
          <span className="back-grey">
            <ProviderLogo id={provider} size={18} />
          </span>
          <span style={{ clipPath: `inset(${100 - pct}% 0 0 0)` }}>
            <ProviderLogo id={provider} size={18} />
          </span>
        </span>
        <b aria-hidden>{short} is back</b>
      </div>
    )
  return (
    <div className="back" {...frame}>
      <span className="back-ring" aria-hidden>
        <svg className="back-arc" width={32} height={32}>
          <circle cx={16} cy={16} r={R} stroke="#26262a" />
          <circle cx={16} cy={16} r={R} stroke="var(--accent)" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
        </svg>
        <ProviderLogo id={provider} size={15} />
      </span>
      <span className="back-text" aria-hidden>
        <b>{short}</b>
        <span>limit reset</span>
      </span>
      <span className="back-pct" aria-hidden>
        {Math.round(pct)}%
      </span>
    </div>
  )
}

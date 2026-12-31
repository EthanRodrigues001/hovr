/** Small pieces the Timeline views share. */
import type { CSSProperties } from 'react'
import { formatDuration } from '../../../shared/usageMath'
import { PROVIDER_META } from '../../lib/providers'
import { ProviderLogo } from '../ProviderLogo'
import { dayOf, type TEvent, type TLimit } from './timelineData'

export const accent = (limit: Pick<TLimit, 'provider'>) => ({ '--c': PROVIDER_META[limit.provider].accent }) as CSSProperties

export const hhmm = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })

export const monthDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export const weekday = (ms: number) => new Date(ms).toLocaleDateString(undefined, { weekday: 'short' })

/** "21:42", "Wed 14:30" or "Dec 28", by how far off it is. */
export function when(ms: number, now: number): string {
  const days = dayOf(ms, now)
  if (days === 0) return hhmm(ms)
  return days > 0 && days < 7 ? `${weekday(ms)} ${hhmm(ms)}` : monthDay(ms)
}

/** Time left, never "0m" while it is still to come. */
export const until = (ms: number) => (ms < 60_000 ? '<1m' : formatDuration(ms))

/** One reset or run-out on a line. */
export function EventRow({ event, now }: { event: TEvent; now: number }) {
  const { limit, at, kind } = event
  const bad = kind === 'runout' ? 'tm-bad' : ''
  return (
    <div className="tm-ag">
      <em>
        <ProviderLogo id={limit.provider} size={13} />
      </em>
      <span>
        <b>
          {limit.tool} {limit.name}
        </b>
        <small className={bad}>{kind === 'runout' ? 'runs out' : kind === 'repeat' ? 'repeat' : `${Math.round(limit.used)}% used`}</small>
      </span>
      <strong className={bad}>
        {hhmm(at)}
        <small>{kind === 'repeat' ? 'expected' : `in ${until(at - now)}`}</small>
      </strong>
    </div>
  )
}

/**
 * Timeline: a tool switch, a strip of the next 24 hours of resets, and one of three views
 * picked in the header: Gantt (every limit window on a zoomable axis), Calendar (resets by
 * day) and Activity (spend per day). Windows repeat on a fixed cadence, so all of the
 * resets follow from one reading (reset time + window length).
 */
import { CalendarClock, LayoutGrid } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ProviderId } from '../../../shared/usage'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { Blank, Waiting } from './Blank'
import { TimelineActivity } from './TimelineActivity'
import { TimelineCalendar } from './TimelineCalendar'
import { TimelineGantt } from './TimelineGantt'
import { EventRow, accent, hhmm, until } from './timelineParts'
import { DAY, HOUR, dateAt, eventsOf, limitsOf, pillsOf, type TEvent } from './timelineData'
import '../../styles/timeline.css'

export type TimelineMode = 'gantt' | 'calendar' | 'activity'

/** Width of the strip's track: the panel is a fixed size. */
const TRACK = 806

function Strip({ events, only, now }: { events: TEvent[]; only: ProviderId | null; now: number }) {
  const [open, setOpen] = useState<string | null>(null)
  const soon = events.filter((e) => e.kind !== 'repeat' && e.at - now <= DAY)
  const pills = pillsOf(soon, now, TRACK)
  const next = soon[0]
  const at = (t: number) => `${((t - now) / DAY) * 100}%`

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !(e.target as Element).closest('.tm-rp, .tm-rpop') && setOpen(null)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const hour = new Date(now)
  hour.setMinutes(0, 0, 0)
  const ticks = Array.from({ length: 25 }, (_, i) => hour.getTime() + (i + 1) * HOUR).filter((t) => t - now <= DAY)
  const shown = pills.find((p) => p.events[0].limit.key + p.events[0].at === open)

  return (
    <div className="tm-rl">
      <div className={`tm-rlk${next?.kind === 'runout' ? ' tm-bad' : ''}`}>
        {next ? (
          <>
            <em style={accent(next.limit)}>
              <ProviderLogo id={next.limit.provider} size={16} />
            </em>
            <div title={`${next.limit.tool} ${next.limit.name}`}>
              <span>
                {next.limit.tool} {next.limit.name} {next.kind === 'runout' ? 'runs out' : 'resets'}
              </span>
              <b>in {until(next.at - now)}</b>
            </div>
          </>
        ) : (
          <div>
            <span>Next 24 hours</span>
            <b>Nothing</b>
          </div>
        )}
      </div>
      <div className="tm-rtr">
        <i className="tm-rax" />
        <span className="tm-rlb tm-rlnow">Now</span>
        <i className="tm-rdt" />
        {ticks.map((t) => {
          const d = new Date(t)
          const major = d.getHours() % 3 === 0
          return (
            <span key={t}>
              <i className={`tm-rtk${major ? ' tm-maj' : ''}`} style={{ left: at(t) }} />
              {major && t - now > 1.2 * HOUR && t - now < 23.3 * HOUR && (
                <span className={`tm-rlb${d.getHours() ? '' : ' tm-day'}`} style={{ left: at(t) }}>
                  {d.getHours() ? hhmm(t) : d.toLocaleDateString(undefined, { weekday: 'short' })}
                </span>
              )}
            </span>
          )
        })}
        {soon.map((e) => (
          <i key={`${e.limit.key}:${e.at}`} className="tm-rst" style={{ left: at(e.at) }} />
        ))}
        {pills.map((p) => {
          const first = p.events[0]
          const id = first.limit.key + first.at
          const tools = [...new Set(p.events.map((e) => e.limit.provider))]
          return (
            <button
              key={id}
              type="button"
              className={`tm-rp${p.events.some((e) => e.kind === 'runout') ? ' tm-bad' : ''}`}
              style={{ left: p.left }}
              aria-expanded={open === id}
              aria-label={p.events.map((e) => `${e.limit.tool} ${e.limit.name} ${e.kind === 'runout' ? 'runs out' : 'resets'} ${hhmm(e.at)}`).join(', ')}
              onClick={() => setOpen(open === id ? null : id)}
            >
              <span>
                {tools.slice(0, 3).map((t) => (
                  <ProviderLogo key={t} id={t} size={13} />
                ))}
              </span>
              <b>{hhmm(first.at)}</b>
              {p.more > 0 && <small>+{p.more}</small>}
            </button>
          )
        })}
        {shown && (
          <div className="tm-rpop" role="dialog" aria-label="Resets" style={{ left: Math.min(shown.left, TRACK - 300) }}>
            {shown.events.map((e) => (
              <EventRow key={`${e.limit.key}:${e.at}`} event={e} now={now} />
            ))}
          </div>
        )}
        {!soon.length && (
          <span className="tm-rno">
            Nothing resets{only ? ` for ${PROVIDER_META[only].short}` : ''} in the next 24 hours
          </span>
        )}
      </div>
    </div>
  )
}

export function TimelineTab({ mode }: { mode: TimelineMode }) {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)
  const [now, setNow] = useState(() => Date.now())
  const [only, setOnly] = useState<ProviderId | null>(null)
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  const all = useMemo(() => limitsOf(providers, usage, now), [providers, usage, now])
  const tools = [...new Set(all.map((l) => l.provider))]
  // a tool that stops reporting while picked falls back to All
  const picked = only && tools.includes(only) ? only : null
  const limits = picked ? all.filter((l) => l.provider === picked) : all
  const events = useMemo(() => eventsOf(limits, now), [limits, now])

  // Activity reads the session logs, so it has something to show without any live limit.
  if (!all.length && mode !== 'activity') {
    if (!providers.length) return <Waiting />
    return <Blank icon={CalendarClock} title="No resets to show" text="Connect a tool to see when each of its limits resets." connect />
  }

  return (
    <div className="tm">
      {tools.length > 0 && (
        <div className="as-switch" role="group" aria-label="Tool">
          <button type="button" aria-pressed={!picked} onClick={() => setOnly(null)}>
            <LayoutGrid size={13} />
            All<em>{all.length}</em>
          </button>
          {tools.map((id) => (
            <button key={id} type="button" aria-pressed={picked === id} onClick={() => setOnly(id)}>
              <ProviderLogo id={id} size={13} />
              {PROVIDER_META[id].short}
              <em>{all.filter((l) => l.provider === id).length}</em>
            </button>
          ))}
        </div>
      )}
      <div className="as-card as-front">
        {all.length > 0 && <Strip events={events} only={picked} now={now} />}
        <div className="tm-view">
          {mode === 'gantt' && <TimelineGantt limits={limits} now={now} />}
          {mode === 'calendar' && <TimelineCalendar key={dateAt(0, now).getTime()} events={events} now={now} />}
          {mode === 'activity' && <TimelineActivity only={picked} events={events} now={now} />}
        </div>
      </div>
    </div>
  )
}

/** Calendar: this month's resets, with a day list from the picked day onward. */
import { useState } from 'react'
import { ProviderLogo } from '../ProviderLogo'
import { dateAt, dayOf, monthCells, type TEvent } from './timelineData'
import { EventRow, monthDay } from './timelineParts'

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const HEADER = 22
const ROW = 28

export function TimelineCalendar({ events, now }: { events: TEvent[]; now: number }) {
  const [day, setDay] = useState(0)
  const cells = monthCells(now)
  const today = (new Date(now).getDay() + 6) % 7
  const on = (n: number) => events.filter((e) => dayOf(e.at, now) === n)

  const dayName = (n: number) => {
    const d = dateAt(n, now)
    const name = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'long' })
    return `${name}, ${monthDay(d.getTime())}`
  }

  // the list is cut to the calendar's height, so neither side leaves a blank block under it
  const groups: Array<{ n: number; rows: TEvent[] }> = []
  let room = (cells.length / 7) * 66 + 54 - (on(day).length ? 0 : HEADER + 46)
  for (const n of [...new Set(events.map((e) => dayOf(e.at, now)).filter((n) => n >= day))]) {
    const fit = Math.floor((room - HEADER) / ROW)
    if (fit < 1) break
    const rows = on(n).slice(0, fit)
    room -= HEADER + rows.length * ROW
    groups.push({ n, rows })
  }

  return (
    <div className="tm-split">
      <div className="tm-cal">
        <div className="tm-cg">
          {WEEKDAYS.map((w, i) => (
            <div key={w} className={`tm-wd${i === today ? ' tm-on' : ''}`}>
              {w}
            </div>
          ))}
          {cells.map((n, i) => {
            if (n === null) return <div key={`blank${i}`} />
            const list = n < 0 ? [] : on(n)
            const tools = [...new Set(list.map((e) => e.limit.provider))]
            const date = dateAt(n, now)
            return (
              <button
                key={n}
                type="button"
                disabled={n < 0}
                className={`tm-tile${n < 0 ? ' tm-past' : n ? '' : ' tm-today'}${n === day ? ' tm-sel' : ''}`}
                aria-label={`${date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}, ${list.length} events`}
                aria-pressed={n === day}
                onClick={() => setDay(n)}
              >
                <span className="tm-lg">
                  {tools.slice(0, 3).map((id) => (
                    <span key={id} className={list.every((e) => e.limit.provider !== id || e.kind === 'repeat') ? 'tm-ex' : ''}>
                      <ProviderLogo id={id} size={15} />
                    </span>
                  ))}
                </span>
                <b>{date.getDate()}</b>
                {list.some((e) => e.kind !== 'repeat') && <u className={list.some((e) => e.kind === 'runout') ? 'tm-bad' : ''} />}
              </button>
            )
          })}
        </div>
        <div className="tm-key3">
          <span>
            <i style={{ background: '#2dd4bf' }} />
            Resets
          </span>
          <span>
            <i style={{ background: '#ff6b6b' }} />
            Runs out
          </span>
          <span style={{ opacity: 0.55 }}>Faded logo: expected weekly repeat</span>
        </div>
      </div>
      <div className="tm-log">
        <div className="tm-agl">
          {!on(day).length && (
            <>
              <h4>{dayName(day)}</h4>
              <div className="tm-ag0">Nothing resets this day</div>
            </>
          )}
          {groups.map((g) => (
            <div key={g.n}>
              <h4>{dayName(g.n)}</h4>
              {g.rows.map((e) => (
                <EventRow key={`${e.limit.key}:${e.at}:${e.kind}`} event={e} now={now} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

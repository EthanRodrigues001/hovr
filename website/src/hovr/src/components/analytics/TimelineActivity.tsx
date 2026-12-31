/**
 * Activity: what each day cost (or its tokens when prices are off), as a dot per day for
 * the whole year or the last 13 weeks, with coming resets on the days ahead. The history
 * scan keeps 90 days; older days show as having none.
 */
import { type CSSProperties, useState } from 'react'
import type { HistoryReport } from '../../../shared/history'
import type { ProviderId } from '../../../shared/usage'
import { compact, usd } from '../../lib/format'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { ReportGate } from './ReportGate'
import { useHistory } from './useHistory'
import { dateAt, dayOf, heatWeeks, spendByDay, sumOf, type TEvent } from './timelineData'
import { accent, hhmm, monthDay } from './timelineParts'

const KEPT = 90
const SHADES = [30, 52, 76, 100]
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface Props {
  only: ProviderId | null
  events: TEvent[]
  now: number
}

export function TimelineActivity(props: Props) {
  const report = useHistory(KEPT)
  return <ReportGate report={report}>{(r) => <Heat {...props} report={r} />}</ReportGate>
}

function Heat({ only, events, now, report }: Props & { report: HistoryReport }) {
  const showCosts = useStore((s) => s.settings.showCostEstimates)
  const [year, setYear] = useState(true)
  const [day, setDay] = useState(0)

  const money = showCosts && report.totals.costUsd !== null
  const spend = spendByDay(report, now, money)
  const value = (n: number) => sumOf(spend.get(n), only)
  const fmt = (v: number) => (money ? usd(v) : `${compact(v)} tokens`)
  const short = (v: number) => (money ? `$${Math.round(v).toLocaleString()}` : compact(v))

  const kept = Array.from({ length: KEPT }, (_, i) => i - KEPT + 1)
  const total = kept.reduce((a, n) => a + value(n), 0)
  const max = Math.max(0, ...kept.map(value))
  const active = kept.filter((n) => value(n) > (money ? 0.005 : 0)).length
  const best = kept.reduce((a, n) => (value(n) > value(a) ? n : a), 0)

  const color = only ? PROVIDER_META[only].accent : '#4c9dff'
  const shade = (p: number) => `color-mix(in srgb,${color} ${p}%,#101012)`
  const level = (v: number) => (max > 0 ? Math.min(3, Math.floor((v / max) * 4)) : 0)

  const upcoming = events.filter((e) => e.kind !== 'repeat')
  const on = (n: number) => upcoming.filter((e) => dayOf(e.at, now) === n)
  const weeks = heatWeeks(now, year)
  const shownDays = weeks.flatMap((w) => w.days).filter((n): n is number => n !== null)
  // switching to 3 months can leave the picked day outside the grid
  const picked = shownDays.includes(day) ? day : 0

  const title = year
    ? String(new Date(now).getFullYear())
    : `${monthDay(dateAt(shownDays[0], now).getTime())} – ${monthDay(dateAt(shownDays[shownDays.length - 1], now).getTime())}`
  const dayLabel = (n: number) => dateAt(n, now).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  const tools = (only ? [only] : report.byProvider.map((p) => p.provider as ProviderId)).map((id) => ({
    id,
    name: PROVIDER_META[id].short,
    day: sumOf(spend.get(picked), id),
    total: kept.reduce((a, n) => a + sumOf(spend.get(n), id), 0)
  }))

  const none = picked > 0 ? 'Nothing resets' : picked <= -KEPT ? 'No history kept this far back' : 'Nothing spent'
  const sum = picked > 0 || picked <= -KEPT ? '' : fmt(value(picked))
  const detail =
    picked > 0
      ? on(picked).map((e) => ({
          key: `${e.limit.key}:${e.kind}`,
          id: e.limit.provider,
          name: `${e.limit.tool} ${e.limit.name}`,
          right: `${e.kind === 'runout' ? 'runs out ' : ''}${hhmm(e.at)}`,
          bad: e.kind === 'runout'
        }))
      : picked > -KEPT
        ? tools.filter((t) => t.day > 0).map((t) => ({ key: t.id, id: t.id, name: t.name, right: fmt(t.day), bad: false }))
        : []

  const row = (id: ProviderId, name: string, right: string, share: number, key: string) => (
    <div key={key} className="tm-sr" style={{ ...accent({ provider: id }), '--p': `${share}%` } as CSSProperties}>
      {share > 0 && <i />}
      <ProviderLogo id={id} size={13} />
      <span>{name}</span>
      <b>{right}</b>
    </div>
  )

  const dot = (n: number) => {
    const future = n > 0
    const old = n <= -KEPT
    const v = future || old ? 0 : value(n)
    const list = future ? on(n) : []
    const note = future ? list.map((e) => `${e.limit.tool} ${e.limit.name}`).join(', ') : old ? 'no history kept' : fmt(v)
    const filled = v > (money ? 0.5 : 0)
    const dark = level(v) >= 2 && only !== 'codex'
    return (
      <button
        key={n}
        type="button"
        className={[
          'tm-dot',
          old && 'tm-old',
          future && 'tm-fu',
          list.some((e) => e.kind === 'runout') && 'tm-out',
          n === 0 && 'tm-today',
          n === picked && 'tm-sel',
          !money && 'tm-nonum'
        ]
          .filter(Boolean)
          .join(' ')}
        style={filled ? { background: shade(SHADES[level(v)]), color: dark ? '#04101f' : '#fff' } : undefined}
        title={`${monthDay(dateAt(n, now).getTime())}${note ? `: ${note}` : ''}`}
        aria-label={`${dayLabel(n)}${note ? `, ${note}` : ''}`}
        aria-pressed={n === picked}
        onClick={() => setDay(n)}
      >
        {list.length > 0 && <ProviderLogo id={list[0].limit.provider} size={year ? 10 : 13} />}
        {filled && money && (v < 999.5 ? Math.round(v) : v < 99_500 ? `${Math.round(v / 1000)}k` : null)}
      </button>
    )
  }

  return (
    <>
      <div className="tm-ah">
        <h3>{title}</h3>
        <p>
          <b>{short(total)}</b>
          <span>{money ? 'Spent' : 'Tokens'}, {KEPT} days</span>
        </p>
        <p>
          <b>{active}</b>
          <span>Active days</span>
        </p>
        <p>
          <b>{max > 0 ? short(max) : '–'}</b>
          <span>Best day{max > 0 ? `, ${monthDay(dateAt(best, now).getTime())}` : ''}</span>
        </p>
        <div className="tm-sg">
          <button type="button" aria-pressed={year} onClick={() => setYear(true)}>
            Year
          </button>
          <button type="button" aria-pressed={!year} onClick={() => setYear(false)}>
            3 months
          </button>
        </div>
      </div>
      <div className={year ? '' : 'tm-as3'}>
        <div className={`tm-heat${year ? ' tm-yr' : ''}`}>
          <div className="tm-hm" style={{ '--n': weeks.length } as CSSProperties}>
            <span />
            {WEEKDAYS.map((w) => (
              <span key={w} className="tm-dl">
                {w}
              </span>
            ))}
            {weeks.map((week, w) => [
              <span key={`m${w}`} className="tm-mo">
                {week.label}
              </span>,
              ...week.days.map((n, k) => (n === null ? <span key={`${w}:${k}`} className="tm-dot tm-old" /> : dot(n)))
            ])}
          </div>
          <div className="tm-leg2">
            <span>
              <i className="tm-o" />
              Coming up
            </span>
            <span>
              <i className="tm-r" />
              Runs out
            </span>
            <span>
              <i className="tm-td1" />
              Today
            </span>
            <span className="tm-more">
              Less
              {SHADES.map((p) => (
                <i key={p} style={{ background: shade(p) }} />
              ))}
              More
            </span>
          </div>
        </div>
        {!year && (
          <div className="tm-sd">
            <h4>
              {dayLabel(picked)}
              <b>{sum}</b>
            </h4>
            {detail.length ? detail.map((d) => row(d.id, d.name, d.right, 0, d.key)) : <div className="tm-no">{none}</div>}
            <h4>
              By tool, {KEPT} days<b>{short(total)}</b>
            </h4>
            {tools.map((t) => row(t.id, t.name, short(t.total), total > 0 ? (t.total / total) * 100 : 0, t.id))}
          </div>
        )}
      </div>
      {year && (
        <div className="tm-dline">
          <b>{dayLabel(picked)}</b>
          {detail.length ? (
            detail.map((d) => (
              <span key={d.key} className={`tm-dc${d.bad ? ' tm-bad' : ''}`}>
                <ProviderLogo id={d.id} size={11} />
                {d.name}
                <b>{d.right}</b>
              </span>
            ))
          ) : (
            <span className="tm-no">{none}</span>
          )}
          <strong>{sum}</strong>
        </div>
      )}
    </>
  )
}

/**
 * Monitor: one chart per tool. Solid line = readings HOVR saved while running, dashed =
 * what happens from here at the recent burn rate, jumping back at every reset.
 */
import { Activity, LayoutGrid } from 'lucide-react'
import { type MouseEvent, useEffect, useState } from 'react'
import { type Forecast, forecastOf } from '../../../shared/forecast'
import type { ProviderId, UsageSample, UsageWindow } from '../../../shared/usage'
import { weekdayTime } from '../../lib/format'
import { edge } from '../../lib/edge'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { Segmented } from '../ui'
import { Blank, Waiting } from './Blank'
import { ChartLoading } from './ChartLoading'
import { useHeatTip } from './HeatTip'
import { ahead, axisOf, DAY, drainPoints, HOUR, leftPoints, pickWindow, type Point, recentRate, runsOut, type Span, split } from './monitorData'
import '../../styles/monitor.css'

type Metric = 'left' | 'drain'

interface Tool {
  id: ProviderId
  plan?: string
  window: UsageWindow | null
  forecast: Forecast | null
}

interface Options {
  metric: Metric
  hours: number
  factor: number
}

const METRICS: ReadonlyArray<{ value: Metric; label: string }> = [
  { value: 'left', label: 'Remaining' },
  { value: 'drain', label: 'Drain rate' }
]
const SPANS: ReadonlyArray<{ value: Span; label: string }> = [
  { value: 'session', label: 'Session' },
  { value: 'weekly', label: 'Weekly' }
]
const HOURS = [1, 3, 6].map((n) => ({ value: n, label: n === 1 ? '1 hour' : `${n} hours` }))
const FACTORS = [
  { value: 0.5, label: 'Half' },
  { value: 1, label: 'Same' },
  { value: 2, label: 'Double' }
]
/** Card inner width in px; chart viewBoxes are cut from it. */
const WIDTH = 1018

const percent = (v: number) => `${v >= 0.05 && v < 10 && v % 1 ? v.toFixed(1) : Math.round(v)}%`

/** Readings for each shown window, far enough back to fill its chart. */
function useReadings(tools: Tool[]): Record<string, UsageSample[]> {
  const [readings, setReadings] = useState<Record<string, UsageSample[]>>({})
  const wanted = tools.filter((t) => t.window && t.forecast)
  const signature = wanted.map((t) => `${t.id}:${t.window!.id}:${t.window!.resetsAt}:${t.window!.usedPercent}`).join('|')
  useEffect(() => {
    let cancelled = false
    void Promise.all(
      wanted.map(async (t) => {
        const since = Date.now() - axisOf(t.forecast!.resetsAt - t.forecast!.startsAt).half
        return [`${t.id}:${t.window!.id}`, await edge.getSamples(t.id, t.window!.id, since).catch(() => [])] as const
      })
    ).then((all) => !cancelled && setReadings((prev) => ({ ...prev, ...Object.fromEntries(all) })))
    return () => {
      cancelled = true
    }
  }, [signature])
  return readings
}

interface Model {
  past: Point[]
  future: Point[]
  /** Used % per hour the dashed line assumes. */
  rate: number
  emptyAt: number | null
  from: number
  to: number
  tick: number
}

function modelOf(f: Forecast, saved: UsageSample[], now: number, { metric, hours, factor }: Options): Model {
  const length = f.resetsAt - f.startsAt
  const { half, tick, bucket } = axisOf(length)
  const readings = [...saved.filter((s) => s.t < now), { t: now, used: f.usedNow }]
  // too few readings yet: fall back to the average pace since the window opened
  const average = f.elapsed >= 0.05 ? f.usedNow / (f.elapsed * length) : 0
  const rate = (recentRate(readings, now, hours) ?? average) * factor
  const left = 100 - f.usedNow
  const emptyAt = runsOut(left, rate, now, f.resetsAt)
  const from = now - half
  const to = now + half
  const perHour = rate * HOUR
  const past = metric === 'left' ? leftPoints(readings) : drainPoints(readings, from, now, bucket)
  const future = metric === 'left' ? ahead(left, rate, now, f.resetsAt, length, to) : [{ t: now, v: perHour }, { t: to, v: perHour }]
  return { past: past.filter((p) => p.t >= from), future, rate: perHour, emptyAt, from, to, tick }
}

function ticks(from: number, to: number, step: number): number[] {
  const at = new Date(from)
  at.setMinutes(0, 0, 0)
  if (step >= DAY) at.setHours(24)
  else at.setHours(Math.ceil((at.getHours() + 1) / (step / HOUR)) * (step / HOUR))
  const out: number[] = []
  while (at.getTime() < to) {
    out.push(at.getTime())
    if (step >= DAY) at.setDate(at.getDate() + step / DAY)
    else at.setHours(at.getHours() + step / HOUR)
  }
  return out
}

function tickLabel(t: number, step: number): string {
  const at = new Date(t)
  if (step < DAY) return at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
  return at.toLocaleDateString(undefined, step === DAY ? { weekday: 'short' } : { month: 'short', day: 'numeric' })
}

function Chart({ id, model, metric, now, width, height, named }: { id: string; model: Model; metric: Metric; now: number; width: number; height: number; named: boolean }) {
  const tip = useHeatTip()
  const { past, future, from, to, tick, emptyAt } = model
  const rem = metric === 'left'
  const max = rem ? 100 : Math.max(1, Math.ceil(Math.max(0, ...past.map((p) => p.v), ...future.map((p) => p.v)) * 1.15))
  const x = (t: number) => ((t - from) / (to - from)) * width
  const y = (v: number) => 14 + (height - 30) * (1 - Math.min(v, max) / max)
  const line = (points: Point[]) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
  const color = PROVIDER_META[id as ProviderId].accent
  const nowX = x(now)
  const marker = rem && emptyAt !== null && emptyAt > now && emptyAt < to ? x(emptyAt) : null

  const move = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const t = from + ((e.clientX - box.left) / box.width) * (to - from)
    const points = t > now ? future : past
    if (!points.length || (t < now && t < points[0].t - HOUR)) return tip.hide()
    const near = points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))
    // along a straight forecast segment, read the value under the pointer
    const next = points.findIndex((p) => p.t >= t)
    const a = points[next - 1]
    const b = points[next]
    const v = a && b && b.t > a.t ? a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t) : near.v
    tip.follow(
      e,
      <>
        <b>{rem ? `${percent(v)} left` : `${percent(v)} per hour`}</b>
        <span>{weekdayTime(t, now)}{t > now ? ' · forecast' : ''}</span>
      </>
    )
  }

  return (
    <div className="mo-plot" ref={tip.ref}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${PROVIDER_META[id as ProviderId].short} usage, past and forecast`} onMouseMove={move} onMouseLeave={tip.hide}>
        <defs>
          <linearGradient id={`mo-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.34" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <path className="mo-line" d={`M0 ${y(v)}H${width}`} />
            {v > 0 && <text x="8" y={y(v) - 3}>{rem ? `${v}%` : +v.toFixed(1)}</text>}
          </g>
        ))}
        {ticks(from, to, tick).map((t) => (
          <g key={t}>
            <path className="mo-line faint" d={`M${x(t)} 0V${height - 16}`} />
            <text x={x(t)} y={height - 5} textAnchor={x(t) < 20 ? 'start' : x(t) > width - 20 ? 'end' : 'middle'}>{tickLabel(t, tick)}</text>
          </g>
        ))}
        {past.length > 1 && (
          <>
            <path d={`${line(past)}L${x(past[past.length - 1].t)} ${y(0)}H${x(past[0].t)}Z`} fill={`url(#mo-${id})`} />
            <path d={line(past)} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          </>
        )}
        <path d={line(future)} fill="none" stroke={color} strokeWidth="1.8" strokeDasharray="5 4" strokeLinejoin="round" />
        <path className="mo-now" d={`M${nowX} 0V${height - 16}`} />
        <text className="mo-nowl" x={nowX + 5} y="10">Now</text>
        <circle cx={nowX} cy={y(future[0].v)} r="4" fill={color} stroke="#0b0b0c" strokeWidth="2" />
        {marker !== null && <circle className="mo-dot" cx={marker} cy={y(0)} r="4" />}
        {marker !== null && named && (
          <text className="mo-empty" x={marker > width - 110 ? marker - 8 : marker + 8} y={y(0) - (marker > width - 110 ? 20 : 7)} textAnchor={marker > width - 110 ? 'end' : 'start'}>
            Empty {weekdayTime(emptyAt!, now)}
          </text>
        )}
      </svg>
      {tip.node}
    </div>
  )
}

function Cell({ tool, readings, options, span, now, width, height, named }: { tool: Tool; readings: Record<string, UsageSample[]>; options: Options; span: Span; now: number; width: number; height: number; named: boolean }) {
  const { id, plan, window: win, forecast } = tool
  const wide = width > 400
  const saved = win && readings[`${id}:${win.id}`]
  const model = forecast && saved ? modelOf(forecast, saved, now, options) : null
  const monthly = win?.kind === 'monthly'
  return (
    <section className="mo-cell">
      <div className="mo-head">
        <ProviderLogo id={id} size={14} />
        <h3>{PROVIDER_META[id].short}</h3>
        {wide && plan && <em>{plan}</em>}
        {monthly && <em>monthly</em>}
        {!forecast && <span className="mo-verdict">no {span} limit</span>}
        {model && (
          <span className={`mo-verdict ${model.emptyAt !== null ? 'bad' : ''}`}>
            {model.emptyAt === null ? `resets ${weekdayTime(forecast!.resetsAt, now)}` : model.emptyAt <= now ? 'empty now' : `empty ${weekdayTime(model.emptyAt, now)}`}
          </span>
        )}
        {model && <strong>{options.metric === 'left' ? percent(100 - forecast!.usedNow) : `${percent(model.rate)}${wide ? '' : '/h'}`}</strong>}
        {model && wide && <em>{options.metric === 'left' ? 'left' : 'per hour'}</em>}
      </div>
      {model ? (
        <Chart id={id} model={model} metric={options.metric} now={now} width={width} height={height} named={named} />
      ) : (
        forecast && <div style={{ height }}><ChartLoading /></div>
      )}
    </section>
  )
}

export function MonitorTab() {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)
  const [now, setNow] = useState(() => Date.now())
  const [only, setOnly] = useState<ProviderId | null>(null)
  const [metric, setMetric] = useState<Metric>('left')
  const [span, setSpan] = useState<Span>('weekly')
  const [hours, setHours] = useState(3)
  const [factor, setFactor] = useState(1)
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  const tools: Tool[] = []
  for (const p of providers) {
    if (!p.enabled || !p.installed || !p.supportsLimits) continue
    const windows = (usage[p.id]?.windows ?? []).filter((w) => forecastOf(w, now))
    if (!windows.length) continue
    const win = pickWindow(windows, span)
    tools.push({ id: p.id, plan: usage[p.id]?.plan, window: win, forecast: win ? forecastOf(win, now) : null })
  }
  // a tool that stops reporting while picked falls back to All
  const picked = tools.find((t) => t.id === only)
  const shown = picked ? [picked] : tools
  const single = shown.length === 1
  const readings = useReadings(shown)

  if (!tools.length) {
    if (!providers.length) return <Waiting />
    return <Blank icon={Activity} title="Nothing to monitor yet" text="Connect a tool and its usage is charted from then on." connect />
  }

  const rows = split(shown.length)
  const height = single ? 340 : shown.length === 2 ? 300 : shown.length === 3 ? 240 : rows.length === 2 ? 185 : rows.length === 3 ? 130 : 120
  const options: Options = { metric, hours, factor: single ? factor : 1 }
  let at = 0

  return (
    <div className="mo">
      <div className="as-switch" role="group" aria-label="Tool">
        <button type="button" aria-pressed={!picked} onClick={() => setOnly(null)}>
          <LayoutGrid size={13} />
          All<em>{tools.length}</em>
        </button>
        {tools.map((t) => (
          <button key={t.id} type="button" aria-pressed={picked === t} onClick={() => setOnly(t.id)}>
            <ProviderLogo id={t.id} size={13} />
            {PROVIDER_META[t.id].short}
          </button>
        ))}
      </div>
      <div className="as-card as-front">
        <div className="mo-bar">
          <Segmented<Metric> value={metric} onChange={setMetric} options={METRICS} />
          <Segmented<Span> value={span} onChange={setSpan} options={SPANS} />
          <span className="mo-gap" />
          Forecast from the last
          <Segmented<number> value={hours} onChange={setHours} options={HOURS} />
          {single && (
            <>
              What if I use
              <Segmented<number> value={factor} onChange={setFactor} options={FACTORS} />
            </>
          )}
        </div>
        {rows.map((count) => {
          const row = shown.slice(at, (at += count))
          return (
            <div className="mo-row" key={row[0].id}>
              {row.map((tool) => (
                <Cell key={tool.id} tool={tool} readings={readings} options={options} span={span} now={now} width={Math.floor((WIDTH - count + 1) / count)} height={height} named={single} />
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

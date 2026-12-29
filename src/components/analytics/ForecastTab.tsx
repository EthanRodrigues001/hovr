/**
 * Forecast: every limit's usage across its own window, against an even pace. The switch
 * picks a tool, the table below lists its limits and its ticks pick the chart's lines.
 * Windows differ in length (5 hours, 7 days), so the chart runs from window start to reset.
 */
import { LayoutGrid, TrendingUp } from 'lucide-react'
import { type CSSProperties, type MouseEvent, useEffect, useMemo, useState } from 'react'
import { type Forecast, forecastOf } from '../../../shared/forecast'
import type { ProviderId, UsageSample, UsageWindow } from '../../../shared/usage'
import { span, weekdayTime } from '../../lib/format'
import { edge } from '../../lib/edge'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { Blank, Waiting } from './Blank'
import { ChartLoading } from './ChartLoading'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const EVEN = '#71717a'

interface Item {
  key: string
  provider: ProviderId
  /** Tool name, e.g. "Cursor". */
  tool: string
  /** Window name without the tool name repeated, e.g. "Models". */
  label: string
  window: UsageWindow
  forecast: Forecast
  /** Tells a tool's own windows apart. */
  shade: string
}

interface Group {
  id: ProviderId
  name: string
  items: Item[]
}

function shadeOf(accent: string, index: number): string {
  const mix = ['', '#fff', '#4fd1c5', '#c084fc'][index % 4]
  return mix ? `color-mix(in srgb, ${accent} 55%, ${mix})` : accent
}

const isOut = (i: Item) => i.forecast.runOutAt !== null

function verdict(f: Forecast, now: number): string {
  if (f.runOutAt !== null) return f.runOutAt <= now ? 'Out now' : `Runs out ${weekdayTime(f.runOutAt, now)}`
  if (f.usedNow <= 0) return 'Not used yet'
  if (f.projectedAtReset === null) return 'Too early to forecast'
  return `${Math.round(100 - f.projectedAtReset)}% spare at reset`
}

/** How much more can be used per hour or day without running out before the reset. */
function safeRate(f: Forecast, now: number): { value: string; per: string } {
  const unit = f.resetsAt - f.startsAt > DAY ? DAY : HOUR
  const left = 100 - f.usedNow
  const rate = Math.min(left, left / Math.max((f.resetsAt - now) / unit, 1e-6))
  return { value: `${rate < 10 && rate > 0 ? rate.toFixed(1) : Math.round(rate)}%`, per: unit === DAY ? '/day' : '/hr' }
}

const pct = (v: number) => `${v > 0 && v < 10 && v % 1 ? v.toFixed(1) : Math.round(v)}%`

/* ---------------------------------- chart ---------------------------------- */

const WIDE = 686
const H = 164
const y = (used: number) => 10 + H - (used / 100) * H
const shareOf = (f: Forecast, t: number) => Math.max(0, Math.min(100, ((t - f.startsAt) / (f.resetsAt - f.startsAt)) * 100))

/** Real readings up to now as [share of window, used %], from an empty window at its start. */
function usedPoints(f: Forecast, samples: UsageSample[], now: number): Array<[number, number]> {
  const past = samples.filter((s) => s.t > f.startsAt && s.t < now).sort((a, b) => a.t - b.t)
  return [[0, 0], ...past.map((s): [number, number] => [shareOf(f, s.t), s.used]), [shareOf(f, now), f.usedNow]]
}

/** Where the dashed projection ends: running out, or at the reset. */
function endPoint(f: Forecast): [number, number] | null {
  if (f.runOutAt !== null) return [shareOf(f, f.runOutAt), 100]
  return f.projectedAtReset === null ? null : [100, Math.min(100, f.projectedAtReset)]
}

function valueAt(share: number, points: Array<[number, number]>, end: [number, number] | null): number | null {
  const all = end ? [...points, end] : points
  for (let i = 1; i < all.length; i++) {
    const [a, b] = all[i - 1]
    const [c, d] = all[i]
    if (share <= c) return c === a ? d : b + ((d - b) * (share - a)) / (c - a)
  }
  return null
}

function Chart({ lines, samples, faint, now }: { lines: Array<{ item: Item; color: string }>; samples: Record<string, UsageSample[]>; faint: boolean; now: number }) {
  const [at, setAt] = useState<number | null>(null)
  // a narrow chart is drawn at its own width, so its labels are not shrunk with it
  const [svg, setSvg] = useState<SVGSVGElement | null>(null)
  const [W, setW] = useState(WIDE)
  useEffect(() => {
    if (!svg) return
    const observer = new ResizeObserver(() => setW(svg.clientWidth && svg.clientWidth < 480 ? svg.clientWidth : WIDE))
    observer.observe(svg)
    return () => observer.disconnect()
  }, [svg])
  const x = (share: number) => 36 + (share / 100) * (W - 44)
  const drawn = lines
    .filter((l) => l.item.forecast.usedNow > 0)
    .map((l) => ({ ...l, points: usedPoints(l.item.forecast, samples[l.item.key] ?? [], now), end: endPoint(l.item.forecast) }))

  const move = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const share = ((((e.clientX - box.left) / box.width) * W - 36) / (W - 44)) * 100
    setAt(share >= 0 && share <= 100 && drawn.length ? share : null)
  }

  return (
    <>
      <svg ref={setSvg} className="as-chart" viewBox={`0 0 ${W} 196`} role="img" aria-label="Usage across each window, against even pace" onMouseMove={move} onMouseLeave={() => setAt(null)}>
        <defs>
          {drawn.map((l, i) => (
            <linearGradient key={l.item.key} id={`as-fc-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={l.color} stopOpacity={faint ? 0.1 : 0.42} />
              <stop offset="1" stopColor={l.color} stopOpacity="0.02" />
            </linearGradient>
          ))}
        </defs>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <path d={`M${x(0)} ${y(v)}H${x(100)}`} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <text x="28" y={y(v) + 4} textAnchor="end">{v}%</text>
          </g>
        ))}
        {['Start', '25%', 'Halfway', '75%', 'Reset'].map((label, i) => (
          <text key={label} x={x(i * 25)} y="193" textAnchor={i === 4 ? 'end' : i ? 'middle' : 'start'}>{label}</text>
        ))}
        <path d={`M${x(0)} ${y(0)}L${x(100)} ${y(100)}`} stroke={EVEN} strokeWidth="1.5" strokeDasharray="5 5" fill="none" />
        {drawn.map((l, i) => {
          const line = l.points.map(([s, u], j) => `${j ? 'L' : 'M'}${x(s)} ${y(u)}`).join('')
          const [s, u] = l.points[l.points.length - 1]
          return (
            <g key={l.item.key} fill="none" stroke={l.color} strokeWidth="1.8" strokeLinejoin="round">
              <path d={`${line}V${y(0)}H${x(0)}Z`} fill={`url(#as-fc-${i})`} stroke="none" />
              <path d={line} />
              {l.end && <path d={`M${x(s)} ${y(u)}L${x(l.end[0])} ${y(l.end[1])}`} strokeDasharray="4 4" />}
              <circle cx={x(s)} cy={y(u)} r="3.5" fill="#0a0a0a" strokeWidth="2" />
              {isOut(l.item) && l.end && <circle cx={x(l.end[0])} cy={y(l.end[1])} r="3.5" fill="#ff6b6b" stroke="none" />}
            </g>
          )
        })}
        {at !== null && <path d={`M${x(at)} ${y(100)}V${y(0)}`} stroke="rgba(255,255,255,0.35)" strokeDasharray="3 3" />}
      </svg>
      {!lines.length && <p className="as-none">Nothing ticked</p>}
      {lines.length > 0 && !drawn.length && <p className="as-none">Nothing used yet</p>}
      {at !== null && (
        <div className="tip as-tip" style={at > 50 ? { right: `calc(${100 - (x(at) / W) * 100}% + 12px)` } : { left: `calc(${(x(at) / W) * 100}% + 12px)` }}>
          {drawn.map((l) => {
            const value = valueAt(at, l.points, l.end)
            const f = l.item.forecast
            return value === null ? null : (
              <div key={l.item.key} className="tip-r">
                <i style={{ background: l.color }} />
                <span>{l.item.tool} {l.item.label}, {weekdayTime(f.startsAt + ((f.resetsAt - f.startsAt) * at) / 100, now)}</span>
                <b>{Math.round(value)}%</b>
              </div>
            )
          })}
          <div className="tip-r">
            <i style={{ background: EVEN }} />
            <span>Even pace</span>
            <b>{Math.round(at)}%</b>
          </div>
        </div>
      )}
    </>
  )
}

/* ---------------------------------- data ----------------------------------- */

/** Stored usage readings for every listed window; a key is missing while it loads. */
function useSamples(items: Item[]): Record<string, UsageSample[]> {
  const [samples, setSamples] = useState<Record<string, UsageSample[]>>({})
  const signature = items.map((i) => `${i.key}:${i.window.resetsAt}:${i.forecast.usedNow}`).join('|')
  useEffect(() => {
    let cancelled = false
    void Promise.all(
      items.map(async (i) => [i.key, await edge.getSamples(i.provider, i.window.id, i.forecast.startsAt).catch(() => [])] as const)
    ).then((all) => !cancelled && setSamples(Object.fromEntries(all)))
    return () => {
      cancelled = true
    }
  }, [signature])
  return samples
}

/* ----------------------------------- tab ----------------------------------- */

function Summary({ group, groups, items, now }: { group: Group | undefined; groups: Group[]; items: Item[]; now: number }) {
  const outs = items.filter(isOut).sort((a, b) => a.forecast.runOutAt! - b.forecast.runOutAt!)
  const first = outs[0]
  const projected = items.map((i) => i.forecast.projectedAtReset).filter((v): v is number => v !== null && v > 0)
  const [big, strong, small] = !group
    ? [String(outs.length), `${outs.length === 1 ? 'limit' : 'limits'} running out`, `of ${items.length}${first ? ` · first ${weekdayTime(first.forecast.runOutAt!, now)}` : ''}`]
    : first
      ? [first.forecast.runOutAt! <= now ? 'Out' : weekdayTime(first.forecast.runOutAt!, now), 'runs out first', first.label]
      : projected.length
        ? [`${Math.round(100 - Math.max(...projected))}%`, 'spare at reset', 'tightest window']
        : [pct(100 - Math.max(...items.map((i) => i.forecast.usedNow))), 'left', 'Too early to forecast']

  const rows = group
    ? group.items.map((i) => ({
        key: i.key,
        logo: null,
        color: i.shade,
        name: i.label,
        note: `Resets in ${span(Math.max(0, i.forecast.resetsAt - now))}`,
        used: i.forecast.usedNow,
        bad: isOut(i)
      }))
    : groups.map((g) => {
        const out = g.items.filter(isOut).length
        const used = Math.max(...g.items.map((i) => i.forecast.usedNow))
        return {
          key: g.id,
          logo: g.id,
          color: PROVIDER_META[g.id].accent,
          name: g.name,
          note: out ? `${out} running out` : used > 0 ? 'On track' : 'Not used yet',
          used,
          bad: out > 0
        }
      })

  return (
    <div className="as-side">
      <div className="as-head">
        <b className={first ? 'bad' : ''}>{big}</b>
        <span>
          <strong>{strong}</strong>
          <small>{small}</small>
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.key} className="as-use" style={{ '--p': `${r.used}%`, '--c': r.color } as CSSProperties}>
          <i />
          {r.logo && <ProviderLogo id={r.logo} size={18} />}
          <span className="as-use-name">
            <b>{r.name}</b>
            <small>{r.note}</small>
          </span>
          <span className="as-num">
            <b className={r.bad ? 'bad' : ''}>{pct(r.used)}</b>
            <small>used</small>
          </span>
        </div>
      ))}
    </div>
  )
}

export function ForecastTab() {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)
  const [now, setNow] = useState(() => Date.now())
  const [view, setView] = useState<ProviderId | 'all'>('all')
  // every limit starts ticked, so remember what was unticked
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  const groups = useMemo(() => {
    const out: Group[] = []
    for (const p of providers) {
      if (!p.enabled || !p.installed || !p.supportsLimits) continue
      const { short, accent } = PROVIDER_META[p.id]
      const items: Item[] = []
      for (const w of usage[p.id]?.windows ?? []) {
        const forecast = forecastOf(w, now)
        if (!forecast) continue
        const label = w.label.replace('Claude & GPT (shared) · ', '')
        items.push({
          key: `${p.id}:${w.id}`,
          provider: p.id,
          tool: short,
          label: label.startsWith(`${short} `) ? label.slice(short.length + 1) : label,
          window: w,
          forecast,
          shade: shadeOf(accent, items.length)
        })
      }
      if (items.length) out.push({ id: p.id, name: short, items })
    }
    return out
  }, [providers, usage, now])

  const all = groups.flatMap((g) => g.items)
  const samples = useSamples(all)

  if (!all.length) {
    // no statuses at all means the first read has not finished
    if (!providers.length) return <Waiting />
    return <Blank icon={TrendingUp} title="No forecast yet" text="Connect a tool to see whether its limits last until they reset." connect />
  }

  const group = groups.find((g) => g.id === view)
  const items = group ? group.items : all
  const shown = items.filter((i) => !off.has(i.key))
  // too many lines to name one by one: colour and name them by tool
  const byTool = !group && shown.length > 4
  const lines = shown.map((item) => ({ item, color: byTool ? PROVIDER_META[item.provider].accent : item.shade }))
  const legend = byTool
    ? groups.filter((g) => shown.some((i) => i.provider === g.id)).map((g) => ({ key: g.id, name: g.name, color: PROVIDER_META[g.id].accent }))
    : lines.map((l) => ({ key: l.item.key, name: group ? l.item.label : `${l.item.tool} ${l.item.label}`, color: l.color }))
  const tick = (keys: string[], on: boolean) => {
    const next = new Set(off)
    for (const key of keys) on ? next.delete(key) : next.add(key)
    setOff(next)
  }
  const loading = shown.some((i) => samples[i.key] === undefined)

  return (
    <div className="as">
      <div>
        <div className="as-switch" role="group" aria-label="Tool">
          <button type="button" aria-pressed={!group} onClick={() => setView('all')}>
            <LayoutGrid size={13} />
            All<em>{all.length}</em>
          </button>
          {groups.map((g) => (
            <button key={g.id} type="button" aria-pressed={group === g} onClick={() => setView(g.id)}>
              <ProviderLogo id={g.id} size={13} />
              {g.name}
              <em>{g.items.length}</em>
            </button>
          ))}
        </div>
        <div className="as-card as-front">
          <div className="as-split">
            <div className="as-view">
              <div className="as-legend">
                {legend.map((l) => (
                  <span key={l.key}><i style={{ background: l.color }} />{l.name}</span>
                ))}
                <span><i style={{ background: EVEN }} />Even pace</span>
              </div>
              <div className="as-plot">{loading ? <ChartLoading /> : <Chart lines={lines} samples={samples} faint={byTool} now={now} />}</div>
            </div>
            <Summary group={group} groups={groups} items={items} now={now} />
          </div>
        </div>
      </div>

      <div className="as-card">
        <table className="as-table as-limits">
          <thead>
            <tr>
              <th className="as-ck">
                <input
                  type="checkbox"
                  aria-label="Show all in the chart"
                  checked={shown.length === items.length}
                  ref={(el) => {
                    if (el) el.indeterminate = shown.length > 0 && shown.length < items.length
                  }}
                  onChange={(e) => tick(items.map((i) => i.key), e.target.checked)}
                />
              </th>
              <th scope="col" className="as-title">{group ? `${group.name} limits` : 'All limits'}</th>
              <th scope="col">Used<span className="as-evenkey">even pace</span></th>
              <th scope="col" className="as-pace">Pace</th>
              <th scope="col" className="as-col-num">Safe to use</th>
              <th scope="col" className="as-resets">Resets in</th>
              <th scope="col" className="as-verdict">Forecast</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => {
              const f = i.forecast
              const idle = f.usedNow <= 0
              const safe = safeRate(f, now)
              const even = f.elapsed * 100
              // keep the number clear of the even-pace tick
              const label = even > f.usedNow && even - f.usedNow < 8 ? even : f.usedNow
              const ticked = !off.has(i.key)
              return (
                <tr key={i.key} className={ticked ? '' : 'out'} onClick={() => tick([i.key], !ticked)}>
                  <td className="as-ck">
                    <input type="checkbox" checked={ticked} aria-label={`Show ${i.tool} ${i.label} in the chart`} onClick={(e) => e.stopPropagation()} onChange={() => tick([i.key], !ticked)} />
                  </td>
                  <td title={`${i.tool} ${i.label}`}>
                    <span className="as-toolname">
                      <ProviderLogo id={i.provider} size={15} />
                      <span>{i.tool} <em>{i.label}</em></span>
                    </span>
                  </td>
                  <td className="as-share">
                    <div style={{ '--p': `${f.usedNow}%`, '--c': PROVIDER_META[i.provider].accent, '--e': `${even}%`, '--l': `${label}%` } as CSSProperties}>
                      <i />
                      <u />
                      <b>{pct(f.usedNow)}</b>
                    </div>
                  </td>
                  <td className={`as-pace ${(f.paceRatio ?? 0) > 1 ? 'bad' : ''}`}>{idle || f.paceRatio === null ? '–' : `${f.paceRatio.toFixed(1)}×`}</td>
                  <td className="as-col-num">{safe.value} <em>{safe.per}</em></td>
                  <td className="as-resets">{span(Math.max(0, f.resetsAt - now))}</td>
                  <td className={`as-verdict ${isOut(i) ? 'bad' : idle ? 'dim' : ''}`}>{verdict(f, now)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

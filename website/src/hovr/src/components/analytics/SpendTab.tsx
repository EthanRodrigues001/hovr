/**
 * Spend: estimated API cost (what this usage would cost at public list prices, not a
 * subscription bill) or tokens, whichever the header switch says: per tool, per day and
 * per model. Falls back to tokens when prices are off or unavailable.
 */
import { type CSSProperties, useId } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { HistoryDay, HistoryProvider, HistoryReport } from '../../../shared/history'
import { totalTokens } from '../../../shared/history'
import { compact, dayLabel, usd } from '../../lib/format'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { ReportGate } from './ReportGate'

export type SpendUnit = 'cost' | 'tokens'

type Fmt = (v: number) => string

const share = (v: number, total: number) => {
  const s = total > 0 ? v / total : 0
  return s > 0 && s < 0.001 ? '<0.1%' : `${(s * 100).toFixed(1)}%`
}

function Donut({ rings }: { rings: Array<{ color: string; part: number }> }) {
  return (
    <svg className="as-donut" width="64" height="64" viewBox="0 0 64 64" aria-hidden>
      {rings.map((ring, i) => {
        const r = 29 - i * 8
        return (
          <g key={i} fill="none" strokeWidth="5">
            <circle cx="32" cy="32" r={r} stroke="rgba(255,255,255,0.07)" />
            <circle
              cx="32"
              cy="32"
              r={r}
              stroke={ring.color}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.max(0.5, ring.part * 100)} 100`}
              transform="rotate(-90 32 32)"
            />
          </g>
        )
      })}
    </svg>
  )
}

function ChartTip({ active, payload, label, fmt }: { active?: boolean; payload?: Array<{ dataKey: string; value: number; color: string }>; label?: string; fmt: Fmt }) {
  if (!active || !payload?.length) return null
  const rows = payload.filter((r) => r.value > 0)
  return (
    <div className="tip">
      <div className="tip-h">{label ? dayLabel(label) : ''}</div>
      {rows.map((r) => (
        <div key={r.dataKey} className="tip-r">
          <i style={{ background: r.color }} />
          <span>{PROVIDER_META[r.dataKey as HistoryProvider].short}</span>
          <b>{fmt(r.value)}</b>
        </div>
      ))}
      {rows.length !== 1 && (
        <div className="tip-r tip-total">
          <span>Total</span>
          <b>{fmt(rows.reduce((n, r) => n + r.value, 0))}</b>
        </div>
      )}
    </div>
  )
}

function Trend({ values }: { values: number[] }) {
  const id = useId()
  const max = Math.max(...values, 0)
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${26 - (max > 0 ? v / max : 0) * 22}`).join(' ')
  const color = PROVIDER_META.claude.accent
  return (
    <svg className="as-trend" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity="0.28" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </linearGradient>
      <polygon points={`0,28 ${pts} 100,28`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Body({ report, days, unit }: { report: HistoryReport; days: number; unit: SpendUnit }) {
  const showCosts = useStore((s) => s.settings.showCostEstimates)
  const priced = showCosts && report.totals.costUsd !== null
  const money = priced && unit === 'cost'
  const fmt: Fmt = money ? usd : compact
  const tokens = totalTokens(report.totals)
  const total = money ? (report.totals.costUsd ?? 0) : tokens

  const tools = report.byProvider
    .map((p) => ({ ...p, value: money ? (p.costUsd ?? 0) : p.tokens }))
    .sort((a, b) => b.value - a.value)
  // a tool with nothing in this unit (e.g. tokens but no price) would only draw a flat line at zero
  const plotted = tools.filter((t) => t.value > 0)
  const chart = report.byDay.map((d) => ({
    date: d.date,
    ...Object.fromEntries(plotted.map((t) => [t.provider, (money ? d.costByProvider : d.byProvider)[t.provider] ?? 0]))
  }))
  const models = report.byModel
    .map((m) => ({ ...m, value: money ? (m.costUsd ?? 0) : totalTokens(m.totals) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12)

  const input = report.totals.input + report.totals.cacheRead + report.totals.cacheWrite
  const perDay = (v: number) => `${compact(v / days)} a day`
  const ofInput = (v: number) => `${share(v, input)} of input`
  const series = (pick: (d: HistoryDay) => number) => report.byDay.map(pick)
  const stats = [
    { label: 'Processed tokens', value: compact(tokens), note: perDay(tokens), series: series((d) => d.tokens) },
    { label: 'Cached input', value: compact(report.totals.cacheRead), note: ofInput(report.totals.cacheRead), series: series((d) => d.cacheRead) },
    { label: 'Uncached input', value: compact(report.totals.input), note: ofInput(report.totals.input), series: series((d) => d.input) },
    { label: 'Output', value: compact(report.totals.output), note: perDay(report.totals.output), series: series((d) => d.output) },
    {
      label: 'Cache savings',
      value: priced ? usd(report.cacheSavingsUsd) : '–',
      note: priced && report.cacheSavingsUsd !== null ? `${usd(report.cacheSavingsUsd / days)} a day` : '',
      series: series((d) => d.savingsUsd)
    }
  ]

  const priceNote = !showCosts
    ? 'Dollar estimates are turned off in Settings → General.'
    : report.pricesAsOf
      ? `What this usage would cost at public API list prices, not your subscription bill (prices updated ${new Date(report.pricesAsOf).toLocaleDateString()}).`
      : 'Prices could not be downloaded, so dollar figures are unavailable.'
  const what = money ? 'Cost' : 'Tokens'

  return (
    <div className="as">
      <div className="as-stack">
        <div className="as-tab">
          <b>{money ? 'Daily cost' : 'Daily tokens'}</b>
        </div>
        <div className="as-front as-merged">
          <div className="as-left">
            <div className="as-sum">
              <div>
                <b>{fmt(total)}</b>
                <small title={priceNote}>
                  {money ? 'API estimate' : 'tokens'} · {compact(report.totals.requests)} requests · {days}d
                </small>
              </div>
              <Donut rings={tools.map((t) => ({ color: PROVIDER_META[t.provider].accent, part: total > 0 ? t.value / total : 0 }))} />
            </div>
            {tools.map((t) => (
              <div key={t.provider} className="as-tool">
                <ProviderLogo id={t.provider} size={18} />
                <span>
                  <b>{PROVIDER_META[t.provider].short}</b>
                  <small>
                    {compact(t.requests)} requests · {money ? `${compact(t.tokens)} tokens` : priced ? usd(t.costUsd) : 'no price'}
                  </small>
                </span>
                <span className="as-num">
                  <b>{fmt(t.value)}</b>
                  <small>{share(t.value, total)}</small>
                </span>
              </div>
            ))}
          </div>
          <div className="as-view">
            <div className="as-legend">
              {plotted.map((t) => (
                <span key={t.provider}>
                  <i style={{ background: PROVIDER_META[t.provider].accent }} />
                  {PROVIDER_META[t.provider].short}
                </span>
              ))}
            </div>
            <div className="as-plot">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    {plotted.map((t) => (
                      <linearGradient key={t.provider} id={`as-${t.provider}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={PROVIDER_META[t.provider].accent} stopOpacity={0.42} />
                        <stop offset="100%" stopColor={PROVIDER_META[t.provider].accent} stopOpacity={0.02} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={dayLabel} axisLine={false} tickLine={false} minTickGap={36} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }} />
                  <YAxis width={44} axisLine={false} tickLine={false} tickFormatter={(v: number) => (money ? `$${compact(v)}` : compact(v))} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 11 }} />
                  <Tooltip content={<ChartTip fmt={fmt} />} cursor={{ stroke: 'rgba(255,255,255,0.25)', strokeDasharray: '3 3' }} />
                  {/* smallest first, so it sits at the bottom of the stack */}
                  {[...plotted].reverse().map((t) => (
                    <Area key={t.provider} type="monotone" dataKey={t.provider} stackId="1" stroke={PROVIDER_META[t.provider].accent} strokeWidth={1.8} fill={`url(#as-${t.provider})`} dot={false} animationDuration={500} />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      <div className="as-card as-strip">
        {stats.map((s) => (
          <div key={s.label}>
            <span className="as-stat-l">{s.label}</span>
            <span className="as-stat-v">
              <b>{s.value}</b>
              <small>{s.note}</small>
            </span>
            <Trend values={s.series} />
          </div>
        ))}
      </div>

      <div className="as-card">
        <table className="as-table">
          <thead>
            <tr>
              <th scope="col" className="as-title">{what} by model</th>
              <th scope="col" className="as-col-tool">Tool</th>
              <th scope="col" className="as-col-num">{what}</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={`${m.provider}:${m.model}`}>
                <td title={m.model}>{m.model}</td>
                <td>
                  <span className="as-toolname">
                    <ProviderLogo id={m.provider} size={15} />
                    {PROVIDER_META[m.provider].short}
                  </span>
                </td>
                <td className="as-col-num">{money && m.costUsd === null ? '–' : fmt(m.value)}</td>
                <td className="as-share">
                  <div style={{ '--p': `${total > 0 ? (m.value / total) * 100 : 0}%`, '--c': PROVIDER_META[m.provider].accent } as CSSProperties}>
                    <i />
                    <b>{money && m.costUsd === null ? '–' : share(m.value, total)}</b>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!priced && <p className="as-note">{priceNote}</p>}
    </div>
  )
}

export function SpendTab({ report, days, unit }: { report: HistoryReport | null | 'failed'; days: number; unit: SpendUnit }) {
  return <ReportGate report={report}>{(r) => <Body report={r} days={days} unit={unit} />}</ReportGate>
}

/**
 * Gantt: a sidebar of limits beside a time axis. Each bar is the current window (time
 * gone against time left, hatched where it will be locked out). Zoom, step through time,
 * or jump to a bar that is off screen.
 */
import { type CSSProperties, useState } from 'react'
import { PROVIDER_META } from '../../lib/providers'
import { formatDuration } from '../../../shared/usageMath'
import { ProviderLogo } from '../ProviderLogo'
import { useFloatTip } from './HeatTip'
import { HOUR, dateAt, dayOf, type TLimit } from './timelineData'
import { accent, hhmm, monthDay, weekday, when } from './timelineParts'

const W = 718
const MODES = ['Day', 'Week', 'Month'] as const
/** Hours in view, hours of that before today, and how far one step moves. */
const SPAN = [24, 192, 744]
const LEAD = [0, 24, 120]
const STEP = [12, 72, 240]

const Arrow = ({ back }: { back?: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={back ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'} />
  </svg>
)

export function TimelineGantt({ limits, now }: { limits: TLimit[]; now: number }) {
  const [mode, setMode] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState(0)
  const tip = useFloatTip()

  const detail = (l: TLimit) => (
    <>
      <b>
        {l.tool} {l.name}
      </b>
      <span>
        {Math.round(l.used)}% used · {Math.round(100 - l.used)}% left
      </span>
      <span>
        {when(l.startsAt, now)} → {when(l.resetsAt, now)}
      </span>
      <span>{l.resetsAt > now ? `Resets in ${formatDuration(l.resetsAt - now)}` : 'Reset due, waiting for a new reading'}</span>
      {l.runOutAt !== null && (
        <span className="tl-warn">
          {l.runOutAt <= now ? 'Used up' : `Runs out ${when(l.runOutAt, now)}`} · locked {formatDuration(l.resetsAt - Math.max(now, l.runOutAt))}
        </span>
      )}
    </>
  )

  const px = (W / (SPAN[mode] * HOUR)) * zoom
  const t0 = dateAt(0, now).getTime() - LEAD[mode] * HOUR + pan
  const t1 = t0 + W / px
  const x = (t: number) => (t - t0) * px
  const clip = (v: number) => Math.max(0, Math.min(W, v))
  const step = (k: number) => setPan((p) => p + k * STEP[mode] * HOUR)

  // columns: every 3 hours in Day view, else one per calendar day
  const columns =
    mode === 0
      ? Array.from({ length: Math.ceil((t1 - t0) / (3 * HOUR)) + 1 }, (_, i) => {
          const from = Math.floor((t0 - dateAt(0, now).getTime()) / (3 * HOUR) + i) * 3 * HOUR + dateAt(0, now).getTime()
          return { key: from, left: x(from), width: 3 * HOUR * px, today: false, label: hhmm(from) }
        })
      : Array.from({ length: dayOf(t1, now) - dayOf(t0, now) + 1 }, (_, i) => {
          const n = dayOf(t0, now) + i
          const d = dateAt(n, now)
          const width = (dateAt(n + 1, now).getTime() - d.getTime()) * px
          const label = width > 52 ? `${weekday(d.getTime())} ${d.getDate()}` : String(d.getDate())
          return { key: d.getTime(), left: x(d.getTime()), width, today: n === 0, label }
        })

  const title =
    mode === 0
      ? new Date(t0 + (t1 - t0) / 2).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
      : `${monthDay(t0)} – ${monthDay(t1 - 1)}`
  const tools = [...new Set(limits.map((l) => l.provider))]
  const later = limits.some((l) => l.resetsAt > t1)

  return (
    <>
      <div className="tm-tb">
        <h2>{title}</h2>
        <div className="tm-nav">
          <button type="button" aria-label="Earlier" onClick={() => step(-1)}>
            <Arrow back />
          </button>
          <button
            type="button"
            disabled={pan === 0 && zoom === 1}
            onClick={() => {
              setPan(0)
              setZoom(1)
            }}
          >
            Today
          </button>
          <button type="button" aria-label="Later" onClick={() => step(1)}>
            <Arrow />
          </button>
        </div>
        <div className="tm-lg3">
          <span>
            <i style={{ background: '#ffffffa6' }} />
            Time gone
          </span>
          <span>
            <i style={{ background: '#ffffff3d' }} />
            Time left
          </span>
          <span>
            <i style={{ background: 'repeating-linear-gradient(135deg,#ff6b6b 0 2px,#4a1d20 2px 5px)' }} />
            Locked out
          </span>
        </div>
        <span className="tm-sp" />
        <div className="tm-sg" role="group" aria-label="Range">
          {MODES.map((m, i) => (
            <button
              key={m}
              type="button"
              aria-pressed={i === mode}
              onClick={() => {
                setMode(i)
                setZoom(1)
                setPan(0)
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className={`tm-gt${tools.length === 1 ? ' tm-solo' : ''}`}>
        <div className="tm-names">
          <div className="tm-th4">
            <span>Limit</span>
            <span>Resets</span>
            <span>Used</span>
          </div>
          {tools.map((id) => (
            <div key={id} className="tm-tg" style={accent({ provider: id })}>
              <i className="tm-tlg" title={PROVIDER_META[id].short}>
                <ProviderLogo id={id} size={15} />
              </i>
              <div>
                {limits
                  .filter((l) => l.provider === id)
                  .map((l) => {
                    const out = l.runOutAt !== null
                    return (
                      <div key={l.key} className="tm-r4">
                        <span className="tm-nm4" title={`${l.tool} ${l.name}`}>
                          <span>{l.name}</span>
                        </span>
                        <span className="tm-use4" style={{ '--p': `${l.used}%` } as CSSProperties}>
                          <i />
                          <b>{Math.round(l.used)}%</b>
                        </span>
                        <span className={`tm-rs4${out ? ' tm-bad' : ''}`}>
                          {out ? (l.runOutAt! <= now ? 'Out now' : `Out ${when(l.runOutAt!, now)}`) : l.resetsAt <= now ? 'Reset due' : when(l.resetsAt, now)}
                        </span>
                      </div>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
        <div className="tm-tl">
          {columns.map((c) => (
            <i key={c.key} className={`tm-col${c.today ? ' tm-td' : ''}`} style={{ left: c.left, width: c.width }} />
          ))}
          <div className="tm-dy">
            {columns.map((c) => (
              <span key={c.key} className={c.today ? 'tm-on' : ''} style={{ left: c.left, width: c.width }}>
                {c.label}
              </span>
            ))}
          </div>
          {tools.map((id) => (
            <div key={id} className="tm-band2">
              {limits
                .filter((l) => l.provider === id)
                .map((l) => {
                  const off = x(l.resetsAt) <= 0 ? 'left' : x(l.startsAt) >= W ? 'right' : null
                  const left = clip(x(l.startsAt))
                  const right = clip(x(l.resetsAt))
                  const width = Math.max(right - left, 6)
                  const name = `${l.tool} ${l.name}`
                  return (
                    <div key={l.key} className="tm-tr" style={accent(l)}>
                      {off ? (
                        <button
                          type="button"
                          className="tm-jump"
                          style={{ [off]: 6 }}
                          aria-label={`Scroll to ${name}`}
                          onClick={() => setPan((p) => p + (off === 'left' ? l.resetsAt : l.startsAt) - (t0 + (t1 - t0) / 2))}
                        >
                          <Arrow back={off === 'left'} />
                        </button>
                      ) : (
                        <span
                          className={`tm-win${x(l.startsAt) < 0 ? ' tm-cl' : ''}${x(l.resetsAt) > W ? ' tm-cr' : ''}`}
                          style={{ left, width }}
                          tabIndex={0}
                          role="img"
                          aria-label={`${name}: ${Math.round(l.used)}% used, resets ${when(l.resetsAt, now)}`}
                          onMouseEnter={(e) => tip.show(e, detail(l))}
                          onMouseLeave={tip.hide}
                          onFocus={(e) => tip.show(e, detail(l))}
                          onBlur={tip.hide}
                        >
                          <i style={{ width: Math.max(0, clip(x(now)) - left) }} />
                          {l.runOutAt !== null && x(l.runOutAt) < W && <u style={{ width: Math.max(0, right - clip(x(l.runOutAt))) }} />}
                        </span>
                      )}
                    </div>
                  )
                })}
            </div>
          ))}
          {x(now) > 0 && x(now) < W && <i className="tm-nowl" style={{ left: x(now) }} />}
          {/* with many rows the bottom is below the fold, so the controls sit at the top */}
          <div className={`tm-fab${limits.length > 14 ? ' tm-high' : ''}`}>
            <div>
              <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z * 1.35))}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M12 6v12M6 12h12" />
                </svg>
              </button>
              <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z * 0.74))}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M6 12h12" />
                </svg>
              </button>
            </div>
            <button type="button" className={later ? 'tm-more' : ''} aria-label="Later" onClick={() => step(1)}>
              <Arrow />
            </button>
          </div>
        </div>
      </div>
      {tip.node}
    </>
  )
}

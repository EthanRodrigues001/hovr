/**
 * One usage window: label and "% left" on the left, a wide bar on the right, and a
 * warning strip underneath only while the limit is on course to run out.
 *
 * The filled part of the bar is what is LEFT; the hatched part is what has been used.
 * The white tick marks where an even spend would sit right now, so a fill that ends
 * before the tick means you are burning faster than the window allows. The pace icon
 * and reset countdown share a chip inside the bar at the right end.
 */
import { AlertTriangle, Gauge, RotateCw, TrendingDown, TrendingUp } from 'lucide-react'
import { type CSSProperties, Fragment, type MouseEvent, type ReactNode } from 'react'
import type { ProviderId, UsageWindow } from '../../shared/usage'
import { forecastOf } from '../../shared/forecast'
import { span } from '../lib/format'
import { formatResetsIn, paceOf, paceRemainingPercent, remainingPercent } from '../../shared/usageMath'
import { PROVIDER_META, remainingTone } from '../lib/providers'
import { rowPercents } from '../lib/windowRow'
import { useFloatTip } from './analytics/HeatTip'
import { ProviderLogo } from './ProviderLogo'

const PACE = {
  ahead: { Icon: TrendingUp, text: 'Ahead of pace, using faster than an even spend' },
  on: { Icon: Gauge, text: 'On pace' },
  under: { Icon: TrendingDown, text: 'Under pace, using slower than an even spend' }
} as const

function RunOut({ window, now }: { window: UsageWindow; now: number }) {
  const fc = forecastOf(window, now)
  if (!fc || fc.runOutAt === null || fc.runOutAt <= now || fc.elapsed < 0.05) return null
  return (
    <div className="wrow-out">
      At this pace this limit runs out in <b>{span(fc.runOutAt - now)}</b>, {span(fc.lockedMs)} before it resets.
    </div>
  )
}

const RING = 2 * Math.PI * 19

/** HOVR's own row: a ring in the tool's colour of what is used around the tool's logo, the figure and countdown on the right. */
export function RingRow({ window, now, provider, sub, action }: { window: UsageWindow; now: number; provider: ProviderId; sub: string; action?: ReactNode }) {
  const used = 100 - remainingPercent(window)
  const resets = formatResetsIn(window, now)?.replace('resets in ', '') ?? null
  return (
    <Fragment>
      <div className="urow" style={{ '--accent': PROVIDER_META[provider].accent } as CSSProperties}>
        {/* the pin sits beside the progressbar, not in it: a progressbar hides its children from screen readers */}
        <div className="urow-mark">
          <div className="urow-ring" role="progressbar" aria-label={window.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={used} aria-valuetext={`${used}% used`}>
            <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
              <circle cx="22" cy="22" r="19" />
              {used > 0 && <circle className="urow-arc" cx="22" cy="22" r="19" strokeDasharray={`${(RING * used) / 100} ${RING}`} transform="rotate(-90 22 22)" />}
            </svg>
            <ProviderLogo id={provider} size={20} />
          </div>
          {action}
        </div>
        <div className="urow-text">
          <b>{window.label}</b>
          {sub && <span>{sub}</span>}
        </div>
        <div className="urow-text urow-end">
          <b>{used}% used</b>
          {resets && <span title="Resets in">{resets}</span>}
        </div>
      </div>
      <RunOut window={window} now={now} />
    </Fragment>
  )
}

export function WindowRow({ window, now, provider }: { window: UsageWindow; now: number; provider: ProviderId }) {
  const { remaining, exact, shown, used } = rowPercents(window.usedPercent)
  const tone = remainingTone(remaining)
  const out = remaining === 0
  const tick = paceRemainingPercent(window, now)
  const pace = paceOf(window, now)
  const resets = formatResetsIn(window, now)?.replace('resets in ', '') ?? null
  const PaceIcon = pace ? PACE[pace].Icon : null
  const tip = useFloatTip()
  const on = (body: ReactNode) => ({ onMouseEnter: (e: MouseEvent<Element>) => tip.show(e, body), onMouseLeave: tip.hide })
  const style = { '--accent': PROVIDER_META[provider].accent } as CSSProperties

  return (
    <Fragment>
    <div className="wrow" style={style}>
      <div className="wrow-info">
        <div className="wrow-label" title={window.label}>
          {window.label}
        </div>
        <div className="wrow-big">
          {tone === 'critical' && <AlertTriangle size={14} className="wrow-alert" aria-hidden />}
          <span className={`wrow-pct tone-pct-${tone}`}>{shown}%</span>
          <span className="wrow-left">{out ? 'left, limit reached' : tone === 'critical' ? 'left, almost out' : 'left'}</span>
        </div>
      </div>
      <div
        className={`bar tone-bar-${tone}`}
        role="progressbar"
        aria-label={window.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={remaining}
        aria-valuetext={`${shown}% left${resets ? `, resets in ${resets}` : ''}${pace ? `. ${PACE[pace].text}` : ''}`}
        tabIndex={0}
        onFocus={(e) => tip.show(e as unknown as MouseEvent<Element>, <><b>{window.label}</b><span>{shown}% left · {used}% used</span>{resets && <span>Resets in {resets}</span>}</>)}
        onBlur={tip.hide}
        {...on(
          <>
            <b>{window.label}</b>
            <span>{shown}% left · {used}% used</span>
            {resets && <span>Resets in {resets}</span>}
          </>
        )}
      >
        <div className="bar-fill" style={{ width: `${exact}%`, minWidth: exact > 0 ? 16 : 0 }} />
        {tick !== null && <div className="bar-tick" style={{ left: `clamp(8px, ${tick}%, calc(100% - 8px))` }} {...on(<><b>Even-spend position</b><span>Where you would be if you used it evenly. Fill ending before this means you are burning faster.</span></>)} />}
        <div className="bar-chips">
          {(resets || PaceIcon) && (
            <span className="bar-chip">
              {PaceIcon && pace && (
                <span className={`wrow-pace pace-${pace}`} {...on(<><b>Pace</b><span>{PACE[pace].text}</span></>)}>
                  <PaceIcon size={12} />
                </span>
              )}
              {resets && (
                <span className="chip-reset">
                  <RotateCw size={10} />
                  {resets}
                </span>
              )}
            </span>
          )}
        </div>
      </div>
      {tip.node}
    </div>
    {out ? (
      <div className="wrow-out wrow-hit" role="status">
        <AlertTriangle size={12} aria-hidden /> Limit reached{resets && (resets === 'resets now' ? <>, <b>resets now</b></> : <>, resets in <b>{resets}</b></>)}
      </div>
    ) : (
      <RunOut window={window} now={now} />
    )}
    </Fragment>
  )
}

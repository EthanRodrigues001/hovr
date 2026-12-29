/**
 * Analytics modal: the notch grown into a dashboard. Four tabs:
 *  - Forecast: will each limit last until it resets, if the current pace holds
 *  - Spend: tokens and estimated API cost from local session logs
 *  - Timeline: when each limit resets (Gantt, calendar) and what each day cost
 *  - Monitor: usage over time per tool, and where the recent burn rate leads
 */
import { ArrowLeft, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { closeNotch } from '../../hooks/useNotchHover'
import { type AnalyticsTab, useStore } from '../../store/appStore'
import { ScrollArea } from '../ScrollArea'
import { Segmented } from '../ui'
import { ForecastTab } from './ForecastTab'
import { MonitorTab } from './MonitorTab'
import { SpendTab, type SpendUnit } from './SpendTab'
import { TimelineTab, type TimelineMode } from './TimelineTab'
import { useHistory } from './useHistory'
import '../../styles/analyticsPages.css'

const TABS: ReadonlyArray<{ value: AnalyticsTab; label: string }> = [
  { value: 'forecast', label: 'Forecast' },
  { value: 'spend', label: 'Spend' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'monitor', label: 'Monitor' }
]
const VIEWS: ReadonlyArray<{ value: TimelineMode; label: string }> = [
  { value: 'gantt', label: 'Gantt' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'activity', label: 'Activity' }
]
const RANGES = [7, 30, 90] as const
const UNITS: ReadonlyArray<{ value: SpendUnit; label: string }> = [
  { value: 'cost', label: 'Cost' },
  { value: 'tokens', label: 'Tokens' }
]

export function AnalyticsView() {
  const tab = useStore((s) => s.analyticsTab)
  const setTab = useStore((s) => s.setAnalyticsTab)
  const showUsage = useStore((s) => s.showUsage)
  const [view, setView] = useState<TimelineMode>('gantt')
  const [days, setDays] = useState<number>(30)
  const report = useHistory(days, tab === 'spend')
  const [unit, setUnit] = useState<SpendUnit>('cost')
  const showCosts = useStore((s) => s.settings.showCostEstimates)
  // without prices there is nothing to switch to
  const priced = showCosts && report !== null && report !== 'failed' && report.totals.costUsd !== null

  // Every tab shrinks the panel to their content: header (50) + content + bottom padding (10).
  const [fit, setFit] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!fit) return
    // a frame later, so resizing the panel does not re-enter the observer
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => useStore.setState({ analyticsH: fit.offsetHeight + 60 }))
    })
    observer.observe(fit)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      useStore.setState({ analyticsH: null })
    }
  }, [fit])

  return (
    <div className="layer an">
      <header className="an-head an-top">
        <div className="an-who">
          <button className="an-round" onClick={showUsage} title="Back to usage" aria-label="Back to usage">
            <ArrowLeft size={15} />
          </button>
          <h1 className="an-title">Analytics</h1>
        </div>
        <div className="an-mid">
          <Segmented<AnalyticsTab> value={tab} onChange={setTab} options={TABS} />
          {tab === 'spend' && (
            <div className="an-ctl">
              {priced && (
                <>
                  <Segmented<SpendUnit> value={unit} onChange={setUnit} options={UNITS} />
                  <i className="an-sep" aria-hidden />
                </>
              )}
              <Segmented<number> value={days} onChange={setDays} options={RANGES.map((n) => ({ value: n, label: `${n}d` }))} />
            </div>
          )}
          {tab === 'timeline' && (
            <div className="an-ctl">
              <Segmented<TimelineMode> value={view} onChange={setView} options={VIEWS} />
            </div>
          )}
        </div>
        <button className="an-round" onClick={closeNotch} title="Close" aria-label="Close">
          <X size={15} />
        </button>
      </header>
      <ScrollArea className="an-scroll an-flush">
        <div ref={setFit}>
          {tab === 'forecast' && <ForecastTab />}
          {tab === 'spend' && <SpendTab report={report} days={days} unit={unit} />}
          {tab === 'timeline' && <TimelineTab mode={view} />}
          {tab === 'monitor' && <MonitorTab />}
        </div>
      </ScrollArea>
    </div>
  )
}

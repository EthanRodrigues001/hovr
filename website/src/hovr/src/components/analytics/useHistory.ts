import { useEffect, useState } from 'react'
import type { HistoryReport } from '../../../shared/history'
import { edge } from '../../lib/edge'
import { createHistoryLoader } from '../../lib/historyCache'
import { useStore } from '../../store/appStore'

/** Last report per range, so reopening the modal shows data at once while a fresh scan runs. */
const reportCache = new Map<string, HistoryReport>()
const load = createHistoryLoader((days) => edge.getHistory(days))

/** Loads the history report for a range; null while the first load runs, 'failed' on error. `enabled = false` skips the log scan (the tab showing does not need it). */
export function useHistory(days: number, enabled = true): HistoryReport | null | 'failed' {
  const showCosts = useStore((s) => s.settings.showCostEstimates)
  const cacheKey = `${days}:${showCosts}`
  const [report, setReport] = useState<HistoryReport | null | 'failed'>(() => reportCache.get(cacheKey) ?? null)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const cached = reportCache.get(cacheKey)
    setReport(cached ?? null)
    load(cacheKey, days)
      .then((r) => {
        reportCache.set(cacheKey, r)
        if (!cancelled) setReport(r)
      })
      .catch(() => !cancelled && !cached && setReport('failed'))
    return () => {
      cancelled = true
    }
  }, [days, cacheKey, enabled])
  return report
}

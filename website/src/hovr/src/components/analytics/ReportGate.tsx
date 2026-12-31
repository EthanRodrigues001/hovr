import type { ReactNode } from 'react'
import type { HistoryReport } from '../../../shared/history'
import { Coins, TriangleAlert } from 'lucide-react'
import { Blank, Waiting } from './Blank'

/** Shared loading / failed / empty handling for the tabs that read the session logs. */
export function ReportGate({
  report,
  children
}: {
  report: HistoryReport | null | 'failed'
  children: (report: HistoryReport) => ReactNode
}) {
  if (report === 'failed') return <Blank icon={TriangleAlert} title="Could not read the session logs" text="Close Analytics and open it again to retry." />
  if (report === null) return <Waiting label="Reading session logs. The first scan can take a few seconds." />
  if (report.providersScanned.length === 0) {
    return (
      <Blank
        icon={Coins}
        title="No spend yet"
        text="No Claude Code, Codex or Antigravity session logs in this period. HOVR reads them from ~/.claude/projects, ~/.codex/sessions and ~/.gemini/antigravity."
      />
    )
  }
  return <>{children(report)}</>
}

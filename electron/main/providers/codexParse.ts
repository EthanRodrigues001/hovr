/**
 * Maps `codex app-server`'s `account/rateLimits/read` result to `UsageLimits`. Pure: no I/O.
 *
 * `primary` / `secondary` are positions, not meanings: a paid plan has a 5 hour primary and weekly
 * secondary, Free/Go have a single monthly primary. The reported window length decides the kind.
 */
import type { UsageLimits, UsageWindow, UsageWindowKind } from '../../../shared/usage'
import { clampPercent, makeUnavailableLimits, makeUsageLimits } from '../../../shared/usageMath'
import { isRecord } from './util'

const SESSION_MINS = 5 * 60
const WEEK_MINS = 7 * 24 * 60
const MONTH_MINS = 30 * 24 * 60

function kindForDuration(mins: number): UsageWindowKind {
  if (mins >= MONTH_MINS) return 'monthly'
  if (mins >= WEEK_MINS) return 'weekly'
  return 'session'
}

const LABELS: Record<UsageWindowKind, string> = {
  session: 'Session',
  weekly: 'Weekly',
  monthly: 'Monthly',
  other: 'Other'
}

export function codexPlanLabel(plan: unknown): string | undefined {
  if (typeof plan !== 'string' || !plan.trim()) return undefined
  const p = plan.trim()
  return p.charAt(0).toUpperCase() + p.slice(1)
}

export function parseCodexRateLimits(result: unknown, account: unknown, checkedAt: string): UsageLimits {
  const rate = isRecord(result) && isRecord(result.rateLimits) ? result.rateLimits : undefined
  if (!rate) return makeUnavailableLimits({ checkedAt, reason: 'probeFailed', message: 'Unexpected response.' })
  const planType = typeof rate.planType === 'string' ? rate.planType : undefined
  const monthlyPlan = planType === 'free' || planType === 'go'

  const windows: UsageWindow[] = []
  const positions = [
    ['primary', rate.primary, monthlyPlan ? MONTH_MINS : SESSION_MINS],
    ['secondary', rate.secondary, WEEK_MINS]
  ] as const
  for (const [id, w, fallbackMins] of positions) {
    if (!isRecord(w) || typeof w.usedPercent !== 'number' || !Number.isFinite(w.usedPercent)) continue
    const mins =
      typeof w.windowDurationMins === 'number' && w.windowDurationMins > 0 ? w.windowDurationMins : fallbackMins
    const kind = kindForDuration(mins)
    const resets = typeof w.resetsAt === 'number' && w.resetsAt > 0 ? new Date(w.resetsAt * 1000) : undefined
    windows.push({
      id,
      kind,
      label: LABELS[kind],
      usedPercent: clampPercent(w.usedPercent),
      windowDurationMins: mins,
      ...(resets ? { resetsAt: resets.toISOString() } : {})
    })
  }

  const info = isRecord(account) && isRecord(account.account) ? account.account : undefined
  const email = typeof info?.email === 'string' && info.email ? info.email : undefined
  const plan = codexPlanLabel(planType)
  const credits = isRecord(result) && isRecord(result.rateLimitResetCredits) ? result.rateLimitResetCredits.availableCount : undefined
  const resets = typeof credits === 'number' && credits > 0 ? Math.floor(credits) : undefined
  const meta = { ...(email ? { account: email } : {}), ...(plan ? { plan } : {}), ...(resets ? { resets } : {}) }

  return windows.length > 0
    ? { ...makeUsageLimits({ checkedAt, windows }), ...meta }
    : { ...makeUnavailableLimits({ checkedAt, reason: 'unsupported', message: 'No Codex limits on this plan.' }), ...meta }
}

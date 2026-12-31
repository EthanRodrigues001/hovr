/**
 * Maps `grok usage --json` to `UsageLimits`. Pure: no I/O.
 */
import type { UsageLimits, UsageWindow, UsageWindowKind } from '../../../shared/usage'
import { clampPercent, makeUnavailableLimits, makeUsageLimits } from '../../../shared/usageMath'
import { isRecord } from './util'

const LABELS: Record<UsageWindowKind, string> = {
  session: 'Session',
  weekly: 'Weekly',
  monthly: 'Monthly',
  other: 'Subscription'
}

export function parseGrokUsage(body: unknown, checkedAt: string): UsageLimits {
  if (!isRecord(body)) return makeUnavailableLimits({ checkedAt, reason: 'probeFailed', message: 'Unexpected response.' })
  if (typeof body.usedPercent !== 'number' || !Number.isFinite(body.usedPercent)) {
    return makeUnavailableLimits({ checkedAt, reason: 'unsupported', message: 'No Grok limits reported.' })
  }
  const kind: UsageWindowKind = body.period === 'weekly' ? 'weekly' : body.period === 'monthly' ? 'monthly' : 'other'
  const end = typeof body.resetsAt === 'string' ? Date.parse(body.resetsAt) : NaN
  const window: UsageWindow = {
    id: 'subscription',
    kind,
    label: LABELS[kind],
    usedPercent: clampPercent(body.usedPercent),
    ...(Number.isFinite(end) ? { resetsAt: new Date(end).toISOString() } : {})
  }
  const plan = typeof body.plan === 'string' && body.plan ? body.plan : undefined
  return { ...makeUsageLimits({ checkedAt, windows: [window] }), ...(plan ? { plan } : {}) }
}

/**
 * Maps `agy usage --json` to usage windows. Pure: no I/O.
 *
 * Buckets report `remaining_fraction` (0-1 REMAINING), so used = (1 - fraction) * 100.
 */
import type { UsageWindow } from '../../../shared/usage'
import { isRecord } from './util'

const WEEK_MINS = 7 * 24 * 60
const SESSION_MINS = 5 * 60

export function parseAgyUsage(body: unknown): UsageWindow[] {
  const command = isRecord(body) && isRecord(body.command) ? body.command : undefined
  const data = command && isRecord(command.data) ? command.data : undefined
  const windows = new Map<string, UsageWindow>()
  for (const group of Array.isArray(data?.groups) ? data.groups : []) {
    if (!isRecord(group)) continue
    for (const bucket of Array.isArray(group.buckets) ? group.buckets : []) {
      if (!isRecord(bucket) || typeof bucket.id !== 'string' || !bucket.id) continue
      const fraction = bucket.remaining_fraction
      if (typeof fraction !== 'number' || !Number.isFinite(fraction)) continue
      const family = bucket.id.startsWith('gemini-')
        ? 'Gemini'
        : bucket.id.startsWith('3p-')
          ? 'Claude & GPT (shared)'
          : (typeof group.name === 'string' && group.name.trim()) || bucket.id
      const weekly = bucket.window === 'weekly'
      const session = bucket.window === '5h'
      const name = typeof bucket.name === 'string' ? bucket.name.trim() : ''
      const reset = typeof bucket.reset_time === 'string' ? Date.parse(bucket.reset_time) : NaN
      windows.set(bucket.id, {
        id: bucket.id,
        label: `${family} · ${weekly ? 'Weekly' : session ? '5-hour' : name || 'Quota'}`,
        kind: weekly ? 'weekly' : session ? 'session' : 'other',
        usedPercent: (1 - Math.max(0, Math.min(1, fraction))) * 100,
        // A zero reset time means "none".
        ...(reset > 0 ? { resetsAt: new Date(reset).toISOString() } : {}),
        ...(weekly ? { windowDurationMins: WEEK_MINS } : session ? { windowDurationMins: SESSION_MINS } : {})
      })
    }
  }
  return [...windows.values()]
}

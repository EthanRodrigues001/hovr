/**
 * Claude limits from Claude Code itself: `claude -p "/usage"`.
 *
 * `/usage` is handled by the CLI (0 turns, 0 tokens, a few seconds), so it costs nothing and
 * hovr never touches a token. Claude Code also refreshes its own login while doing it. The output
 * is plain text meant for people, so the parser only trusts the "Current ...: N% used" lines and
 * their "resets ..." tail, and ignores everything else (the advice sections change).
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { UsageLimits, UsageWindow } from '../../../shared/usage'
import { clampPercent, makeUnavailableLimits, makeUsageLimits } from '../../../shared/usageMath'
import { findCli, runCli } from './cli'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const SESSION_MINS = 5 * 60
const WEEK_MINS = 7 * 24 * 60

/** Offset (ms) of an IANA zone from UTC at a given instant. */
function zoneOffsetMs(tz: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric'
  }).formatToParts(new Date(at))
  const n = (t: string): number => Number(parts.find((p) => p.type === t)?.value)
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(at / 1000) * 1000
}

/** Wall-clock time in a zone -> UTC ms (two passes handle DST edges well enough for a reset time). */
function wallToUtc(tz: string, y: number, mo: number, d: number, h: number, mi: number): number {
  const guess = Date.UTC(y, mo, d, h, mi)
  const first = guess - zoneOffsetMs(tz, guess)
  return guess - zoneOffsetMs(tz, first)
}

/** "Nov 26, 3am (Asia/Kolkata)" / "3:30pm (UTC)" / "Dec 2, 3:30pm" -> ISO string, or undefined. */
export function parseResetText(raw: string, now: Date, localTz: string): string | undefined {
  const m = raw.trim().replace(/\b20\d\d,\s*/, '').match(/^(?:([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*(?:\(([^)]+)\))?$/i)
  if (!m) return undefined
  const tz = m[6]?.trim() || localTz
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
  } catch {
    return undefined
  }
  let hour = Number(m[3]) % 12
  if (m[5].toLowerCase() === 'pm') hour += 12
  const minute = m[4] ? Number(m[4]) : 0
  if (hour > 23 || minute > 59) return undefined

  const nowMs = now.getTime()
  const nowInTz = new Date(nowMs + zoneOffsetMs(tz, nowMs))
  let y = nowInTz.getUTCFullYear()
  let mo = nowInTz.getUTCMonth()
  let d = nowInTz.getUTCDate()
  if (m[1]) {
    const idx = MONTHS.indexOf(m[1].toLowerCase())
    if (idx < 0) return undefined
    mo = idx
    d = Number(m[2])
    let t = wallToUtc(tz, y, mo, d, hour, minute)
    if (t < nowMs - 36 * 3600_000) t = wallToUtc(tz, y + 1, mo, d, hour, minute) // "Jan 2" read in December
    return new Date(t).toISOString()
  }
  let t = wallToUtc(tz, y, mo, d, hour, minute) // time only: the next such moment
  if (t <= nowMs) t += 24 * 3600_000
  return new Date(t).toISOString()
}

export function parseClaudeUsageText(text: string, checkedAt: string): UsageLimits {
  const now = new Date(checkedAt)
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const windows: UsageWindow[] = []
  const seen = new Set<string>()

  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*Current\s+(session|week)\s*(?:\(([^)]*)\))?\s*:\s*(\d+(?:\.\d+)?)%\s*used(?:.*?[·•|-]\s*resets\s+(.+?)|\s*[·•|-].*?)?\s*$/i)
    if (!m) continue
    const isSession = m[1].toLowerCase() === 'session'
    const scope = m[2]?.replace(/\s*only$/i, '').trim()
    const scoped = scope && !/^all models$/i.test(scope) ? scope : undefined
    const id = isSession ? 'five_hour' : scoped ? `seven_day_${scoped.toLowerCase().replace(/[^a-z0-9]+/g, '_')}` : 'seven_day'
    if (seen.has(id)) continue
    seen.add(id)
    const resetsAt = m[4] ? parseResetText(m[4], now, localTz) : undefined
    windows.push({
      id,
      kind: isSession ? 'session' : 'weekly',
      label: isSession ? 'Session' : scoped ? `Weekly · ${scoped}` : 'Weekly',
      windowDurationMins: isSession ? SESSION_MINS : WEEK_MINS,
      usedPercent: clampPercent(Number(m[3])),
      ...(resetsAt ? { resetsAt } : {})
    })
  }

  // A half-read output must fail, not silently drop limit rows.
  const limitLines = text.match(/^\s*Current\s+(session|week)\b/gim)?.length ?? 0
  if (!seen.has('five_hour') || windows.length < limitLines) {
    return makeUnavailableLimits({ checkedAt, reason: 'probeFailed', message: 'Could not read /usage output.' })
  }
  return makeUsageLimits({ checkedAt, windows })
}

export function findClaude(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const name = process.platform === 'win32' ? 'claude.exe' : 'claude'
  return findCli('claude', env, [join(homedir(), '.local', 'bin', name)])
}

/** Who is signed in, as Claude Code reports it. */
export async function readClaudeEmail(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const bin = await findClaude(env)
  if (!bin) return undefined
  const res = await runCli(bin, ['auth', 'status', '--json'], env, 15_000)
  try {
    const email = (JSON.parse(res.stdout) as { email?: unknown }).email
    return typeof email === 'string' && email ? email : undefined
  } catch {
    return undefined
  }
}

// Skip MCP servers: nothing here needs them, and each poll would start them.
const ARGS = ['-p', '/usage', '--strict-mcp-config']
// Without this every poll runs the user's SessionStart hooks. It applies to this one call only.
const NO_HOOKS = ['--settings', '{"disableAllHooks":true}']

export async function readClaudeUsageViaCli(env: NodeJS.ProcessEnv = process.env): Promise<UsageLimits> {
  const checkedAt = new Date().toISOString()
  const bin = await findClaude(env)
  if (!bin) return makeUnavailableLimits({ checkedAt, reason: 'unsupported', message: 'Claude Code was not found.' })
  // No hooks and no session file per poll. Older CLIs lack these flags, so drop them one at a time.
  let res = await runCli(bin, [...ARGS, ...NO_HOOKS, '--no-session-persistence'], env)
  for (const args of [[...ARGS, ...NO_HOOKS], ARGS]) {
    if (res.ok || !/unknown option/i.test(res.stderr)) break
    res = await runCli(bin, args, env)
  }
  if (!res.ok) return makeUnavailableLimits({ checkedAt, reason: 'probeFailed', message: 'Claude Code /usage did not answer.' })
  return parseClaudeUsageText(res.stdout, checkedAt)
}

/**
 * Watches Claude Code and Codex session logs (read only) and tells the notch when an agent finishes
 * a turn or stops to ask something. The decisions live in shared/agentState.ts.
 */
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AGENT_POP_ENABLED, QUIET_MS, nextEvent, readClaude, readCodex, type AgentPhase, type AgentRead, type AgentTool } from '../../shared/agentState'
import { loadSettings } from '../store/settings'
import { pushState } from './state'

const POLL_MS = 2000
/** A log untouched this long is not a live session. */
const LIVE_MS = 10 * 60_000
const TAIL = 128 * 1024

interface Seen {
  mtime: number
  read: AgentRead
  /** The phase already acted on (or deliberately ignored at first sight). */
  confirmed?: AgentPhase
  /** When this log was first seen working, in case the turn's start is beyond the tail. */
  workingSince: number
}

const seen = new Map<string, Seen>()
let timer: NodeJS.Timeout | undefined

const dirs = (p: string): string[] => {
  try {
    return readdirSync(p)
  } catch {
    return []
  }
}

function claudeLogs(): string[] {
  const root = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects')
  return dirs(root).flatMap((d) => dirs(join(root, d)).filter((f) => f.endsWith('.jsonl')).map((f) => join(root, d, f)))
}

function codexLogs(): string[] {
  const root = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions')
  const out: string[] = []
  for (const back of [0, 1]) {
    const d = new Date(Date.now() - back * 86_400_000)
    const day = join(root, String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0'))
    for (const f of dirs(day)) if (f.startsWith('rollout-') && f.endsWith('.jsonl')) out.push(join(day, f))
  }
  return out
}

function tail(file: string, size: number): string[] {
  const fd = openSync(file, 'r')
  try {
    const len = Math.min(size, TAIL)
    const buf = Buffer.alloc(len)
    readSync(fd, buf, 0, len, size - len)
    return buf.toString('utf8').split('\n')
  } finally {
    closeSync(fd)
  }
}

function check(tool: AgentTool, file: string, now: number): void {
  let st
  try {
    st = statSync(file)
  } catch {
    return
  }
  if (now - st.mtimeMs > LIVE_MS) {
    seen.delete(file)
    return
  }
  let s = seen.get(file)
  if (!s || s.mtime !== st.mtimeMs) {
    const read = (tool === 'claude' ? readClaude : readCodex)(tail(file, st.size))
    s = { mtime: st.mtimeMs, read, confirmed: s?.confirmed, workingSince: s?.workingSince ?? 0 }
    if (read.phase === 'working') {
      s.confirmed = 'working'
      s.workingSince ||= now
    }
    seen.set(file, s)
  }
  if (s.confirmed === undefined) s.confirmed = s.read.phase // already finished when HOVR looked: not news
  if (now - s.mtime < QUIET_MS) return
  const read = s.read.startedAt > 0 ? s.read : { ...s.read, startedAt: s.workingSince || 0 }
  const event = nextEvent(tool, s.confirmed, read, s.mtime)
  if (event) {
    console.log('[agents] pop', event.tool, event.kind, event.seconds)
    pushState.agentPop(event)
  }
  if (s.read.phase === 'done' || s.read.phase === 'waiting') {
    s.confirmed = s.read.phase
    s.workingSince = 0
  }
}

/** Listing every old log each time would be wasteful: only the recently touched ones are followed. */
let live: Array<[AgentTool, string]> = []
let ticks = 0

function poll(): void {
  if (!loadSettings().agentPop) return seen.clear()
  const now = Date.now()
  try {
    if (ticks++ % 5 === 0) {
      const fresh = (f: string): boolean => {
        try {
          return now - statSync(f).mtimeMs <= LIVE_MS
        } catch {
          return false
        }
      }
      live = [...claudeLogs().filter(fresh).map((f): [AgentTool, string] => ['claude', f]), ...codexLogs().filter(fresh).map((f): [AgentTool, string] => ['codex', f])]
    }
    for (const [tool, f] of live) check(tool, f, now)
  } catch (e) {
    console.warn('[agents] watch failed:', (e as Error).message)
  }
}

export function startAgentWatch(): void {
  if (timer || !AGENT_POP_ENABLED) return
  timer = setInterval(poll, POLL_MS)
  timer.unref()
}

export function stopAgentWatch(): void {
  if (timer) clearInterval(timer)
  timer = undefined
  seen.clear()
}

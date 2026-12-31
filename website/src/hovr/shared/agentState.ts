/**
 * What a coding agent is doing, read from the tail of its own session log (nothing is installed
 * into the tool). Pure, so it can be tested: the watcher in electron/main/agents.ts feeds it lines.
 *
 * shortcut: Claude Code's permission prompts are not written to its log, so only an explicit question
 * (AskUserQuestion / ExitPlanMode) counts as "waiting" for it; Codex logs its approval requests.
 */
/** Built and tested but held back: flip to true in the release that ships it (watcher, settings card). */
export const AGENT_POP_ENABLED = false

export type AgentTool = 'claude' | 'codex'
export type AgentKind = 'done' | 'waiting'
export type AgentPhase = 'working' | AgentKind | 'unknown'

export interface AgentEvent {
  tool: AgentTool
  kind: AgentKind
  /** How long the turn ran, in seconds (0 when unknown). */
  seconds: number
}

export interface AgentRead {
  phase: AgentPhase
  /** When the turn started (ms), for the "ran for" figure. */
  startedAt: number
}

/** A turn shorter than this is a quick reply, not worth a pop. */
export const MIN_TURN_S = 15
/** The log must be quiet this long before "done" or "waiting" is believed (ms). */
export const QUIET_MS = 3000

const ASK = new Set(['AskUserQuestion', 'ExitPlanMode'])

function parse(line: string): Record<string, any> | null {
  try {
    const v = JSON.parse(line)
    return v && typeof v === 'object' ? v : null
  } catch {
    return null // the first line of a tail read is often cut in half
  }
}

const at = (v: Record<string, any>): number => Date.parse(v.timestamp) || 0

export function readClaude(lines: string[]): AgentRead {
  let startedAt = 0
  let phase: AgentPhase = 'unknown'
  for (const line of lines) {
    const v = parse(line)
    if (!v || v.isSidechain || (v.type !== 'user' && v.type !== 'assistant')) continue
    const content = v.message?.content
    const blocks: any[] = Array.isArray(content) ? content : []
    if (v.type === 'user') {
      // a person's prompt starts a turn; a tool result is the turn carrying on
      if (!blocks.some((b) => b?.type === 'tool_result')) startedAt = at(v)
      phase = 'working'
    } else {
      const tools = blocks.filter((b) => b?.type === 'tool_use')
      if (tools.some((b) => ASK.has(b.name))) phase = 'waiting'
      else phase = tools.length > 0 ? 'working' : 'done'
    }
  }
  return { phase, startedAt }
}

export function readCodex(lines: string[]): AgentRead {
  let startedAt = 0
  let phase: AgentPhase = 'unknown'
  for (const line of lines) {
    const v = parse(line)
    const t = v?.type === 'event_msg' ? String(v.payload?.type ?? '') : ''
    if (!v || !t) continue
    if (t === 'task_started') (startedAt = at(v)), (phase = 'working')
    else if (t === 'task_complete') phase = 'done'
    else if (/approval_request$/.test(t)) phase = 'waiting'
    else if (t === 'exec_command_begin' || t === 'patch_apply_begin') phase = 'working'
  }
  return { phase, startedAt }
}

/**
 * Compare what a log said last time with what it says now. Only a move from "working" into
 * "done" or "waiting" is news; a log that was already finished when HOVR started is not.
 */
export function nextEvent(tool: AgentTool, before: AgentPhase | undefined, now: AgentRead, endedAt: number): AgentEvent | null {
  if (before !== 'working' || (now.phase !== 'done' && now.phase !== 'waiting')) return null
  const seconds = now.startedAt > 0 ? Math.max(0, Math.round((endedAt - now.startedAt) / 1000)) : 0
  if (now.phase === 'done' && seconds < MIN_TURN_S) return null
  return { tool, kind: now.phase, seconds }
}

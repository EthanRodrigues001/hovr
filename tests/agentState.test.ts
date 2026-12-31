import { describe, expect, it } from 'vitest'
import { nextEvent, readClaude, readCodex } from '../shared/agentState'

const j = (o: unknown) => JSON.stringify(o)
const user = (t: string, text = true) =>
  j({ type: 'user', timestamp: t, message: { content: text ? [{ type: 'text', text: 'go' }] : [{ type: 'tool_result' }] } })
const asst = (t: string, ...blocks: object[]) => j({ type: 'assistant', timestamp: t, message: { content: blocks } })

describe('readClaude', () => {
  it('a text-only answer after a prompt is done, with the turn start', () => {
    const r = readClaude(['{"cut', user('2026-01-01T00:00:00Z'), asst('2026-01-01T00:00:40Z', { type: 'tool_use', name: 'Bash' }), user('2026-01-01T00:00:41Z', false), asst('2026-01-01T00:01:00Z', { type: 'text' })])
    expect(r.phase).toBe('done')
    expect(r.startedAt).toBe(Date.parse('2026-01-01T00:00:00Z'))
  })
  it('a tool call still going is working; a question is waiting', () => {
    expect(readClaude([user('2026-01-01T00:00:00Z'), asst('2026-01-01T00:00:05Z', { type: 'tool_use', name: 'Bash' })]).phase).toBe('working')
    expect(readClaude([user('2026-01-01T00:00:00Z'), asst('2026-01-01T00:00:05Z', { type: 'tool_use', name: 'AskUserQuestion' })]).phase).toBe('waiting')
  })
  it('ignores sub-agent lines and other record types', () => {
    const side = j({ type: 'assistant', isSidechain: true, message: { content: [{ type: 'text' }] } })
    expect(readClaude([user('2026-01-01T00:00:00Z'), side, j({ type: 'mode' })]).phase).toBe('working')
  })
})

describe('readCodex', () => {
  const ev = (t: string, type: string) => j({ type: 'event_msg', timestamp: t, payload: { type } })
  it('follows task start, approval and completion', () => {
    expect(readCodex([ev('2026-01-01T00:00:00Z', 'task_started')]).phase).toBe('working')
    expect(readCodex([ev('2026-01-01T00:00:00Z', 'task_started'), ev('2026-01-01T00:00:09Z', 'exec_approval_request')]).phase).toBe('waiting')
    expect(readCodex([ev('2026-01-01T00:00:00Z', 'task_started'), ev('2026-01-01T00:00:30Z', 'task_complete')]).phase).toBe('done')
  })
})

describe('nextEvent', () => {
  const done = { phase: 'done' as const, startedAt: 1_000 }
  it('fires only when a working log finishes a real turn', () => {
    expect(nextEvent('claude', 'working', done, 1_000 + 40_000)).toEqual({ tool: 'claude', kind: 'done', seconds: 40 })
    expect(nextEvent('claude', 'done', done, 41_000)).toBeNull() // was already finished
    expect(nextEvent('claude', undefined, done, 41_000)).toBeNull() // first sight
    expect(nextEvent('claude', 'working', done, 1_000 + 5_000)).toBeNull() // a quick reply
  })
  it('a question pops even after a short turn', () => {
    expect(nextEvent('codex', 'working', { phase: 'waiting', startedAt: 1_000 }, 3_000)?.kind).toBe('waiting')
  })
})

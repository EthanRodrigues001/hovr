/**
 * "Agent done / waiting": a coding agent finished its turn or stopped to ask. The closed notch grows for a
 * few seconds with the tool's own logo and what happened, then settles back.
 */
import type { CSSProperties } from 'react'
import { Check, MessageCircleQuestion } from 'lucide-react'
import type { AgentEvent } from '../../shared/agentState'
import { PROVIDER_META } from '../lib/providers'
import { ProviderLogo } from './ProviderLogo'

export const AGENT_SIZE = { width: 300, height: 48 }
export const AGENT_MS = 4500

export function ranFor(seconds: number): string {
  const m = Math.floor(seconds / 60)
  return m > 0 ? `${m}m ${seconds % 60}s` : `${seconds}s`
}

export function AgentPop({ event: { tool, kind, seconds } }: { event: AgentEvent }) {
  const { short, accent } = PROVIDER_META[tool]
  const done = kind === 'done'
  const sub = done ? (seconds > 0 ? `Ran for ${ranFor(seconds)}` : 'Your turn') : 'Waiting for your answer'
  return (
    <div className="back agent" style={{ width: AGENT_SIZE.width, height: AGENT_SIZE.height, '--accent': accent } as CSSProperties} role="status" aria-label={`${short} ${done ? 'finished' : 'needs you'}`}>
      <span className="back-ring">
        <ProviderLogo id={tool} size={20} />
      </span>
      <span className="back-text" aria-hidden>
        <b>{done ? `${short} finished` : `${short} needs you`}</b>
        <span>{sub}</span>
      </span>
      <span className={`agent-badge ${done ? '' : 'is-wait'}`} aria-hidden>
        {done ? <Check size={14} strokeWidth={3} /> : <MessageCircleQuestion size={14} strokeWidth={2.6} />}
      </span>
    </div>
  )
}

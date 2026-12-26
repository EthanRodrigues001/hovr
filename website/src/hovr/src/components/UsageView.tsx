/**
 * The open notch's main view: one card per provider with its usage windows, then a
 * short list of tools that were detected but cannot show limits.
 */
import { RotateCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { ProviderId, ProviderStatus, UsageLimits, UsageWindow } from '../../shared/usage'
import { PROVIDER_META } from '../lib/providers'
import { ProviderLogo } from './ProviderLogo'
import { limitsNotice, worstRemainingPercent } from '../../shared/usageMath'
import { useStore } from '../store/appStore'
import { ProviderRing } from './ProviderRing'
import { RingRow, WindowRow } from './WindowRow'
import { Skeleton } from './settings/kit'

function ago(iso: string | undefined, now: number): string {
  if (!iso) return ''
  const mins = Math.floor((now - Date.parse(iso)) / 60_000)
  if (!Number.isFinite(mins) || mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ago`
}

function ProviderCard({
  status,
  limits,
  now
}: {
  status: ProviderStatus
  limits: UsageLimits | undefined
  now: number
}) {
  const windows = limits?.windows ?? []
  // "Claude & GPT (shared) · 5-hour", "… · Weekly": say the shared part once, in the heading.
  const [head, ...rest] = windows.map((w) => w.label.split(' · ')[0])
  const group = rest.length && rest.every((h) => h === head) && windows.every((w) => w.label.includes(' · ')) ? head : undefined
  const resets = limits?.resets ?? 0
  const rings = useStore((s) => s.settings.usageStyle === 'rings')
  const short = (w: UsageWindow) => (group ? { ...w, label: w.label.slice(group.length + 3) } : w)
  const stale = status.stale && <div className="pcard-warn">Showing the last reading. {status.lastError}</div>
  // Ring rows carry the tool's logo, so they need no card heading; the name goes under each title.
  if (rings) {
    const sub = [status.label, status.plan, group?.replace(' (shared)', '')].filter(Boolean).join(' · ')
    return (
      <section className="pcard">
        <div className="pgroup">
          {windows.map((w, i) => (
            <RingRow
              key={w.id}
              window={short(w)}
              now={now}
              provider={status.id}
              sub={i === 0 && resets > 0 ? `${sub} · ${resets} ${resets === 1 ? 'reset' : 'resets'}` : sub}
            />
          ))}
        </div>
        {stale}
      </section>
    )
  }
  return (
    <section className="pcard">
      <header className="pcard-head">
        <ProviderRing id={status.id} remaining={worstRemainingPercent(windows)} size={28} />
        <span className="pcard-name">{status.label}</span>
        {status.plan && <span className="pcard-plan">{status.plan}</span>}
        {group && <span className="pcard-plan">{group.replace(' (shared)', '')}</span>}
        <span className="spacer" />
        {resets > 0 && (
          <span className="pcard-resets" title="Saved limit resets you can use to clear a limit early">
            <RotateCw size={11} aria-hidden />
            {resets} {resets === 1 ? 'reset' : 'resets'}
          </span>
        )}
        <span className="pcard-updated">{ago(limits?.checkedAt, now)}</span>
      </header>
      <div className="pgroup">
        {windows.map((w) => (
          <WindowRow
            key={w.id}
            window={short(w)}
            now={now}
            provider={status.id}
          />
        ))}
      </div>
      {stale}
    </section>
  )
}

const SHOWCASE: ProviderId[] = ['claude', 'codex', 'cursor', 'antigravity', 'grok', 'opencode']

function EmptyState() {
  const providers = useStore((s) => s.providers)
  const refresh = useStore((s) => s.refresh)
  const refreshing = useStore((s) => s.refreshing)
  const openSettings = useStore((s) => s.openSettings)
  const switchedOff = providers.some((p) => p.installed && !p.enabled)
  return (
    <div className="empty">
      <div className="empty-logos">
        {SHOWCASE.map((id) => (
          <div key={id} className="empty-tool" title={PROVIDER_META[id].short}>
            <ProviderLogo id={id} size={26} />
            <span>{PROVIDER_META[id].short}</span>
          </div>
        ))}
      </div>
      <h2>{switchedOff ? 'Every connected tool is switched off' : 'No AI tools connected yet'}</h2>
      <p className="muted">
        {switchedOff
          ? 'Turn a tool back on in Settings to see its limits here.'
          : 'Install one of these and sign in. hovr finds it on its own and shows how much of each limit is left.'}
      </p>
      <div className="empty-actions">
        <button className="btn" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? 'Looking…' : 'Look again'}
        </button>
        <button className="btn btn-ghost" onClick={() => openSettings('providers')}>
          Open settings
        </button>
      </div>
    </div>
  )
}

export function UsageView() {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)

  // Tick so countdowns and "updated" labels stay fresh while the card is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  const { live, attention, detected } = useMemo(() => {
    const active = providers.filter((p) => p.enabled && p.installed)
    const hasBars = (p: ProviderStatus) => (usage[p.id]?.windows.length ?? 0) > 0
    return {
      live: active.filter((p) => p.supportsLimits && hasBars(p)),
      attention: active.filter((p) => p.supportsLimits && !hasBars(p)),
      detected: active.filter((p) => !p.supportsLimits)
    }
  }, [providers, usage])

  if (providers.length === 0) return <Skeleton rows={3} label="Reading your AI tools…" />

  if (live.length + attention.length + detected.length === 0) {
    return <EmptyState />
  }

  return (
    <div className="usage-list">
      {live.map((p) => (
        <ProviderCard key={p.id} status={p} limits={usage[p.id]} now={now} />
      ))}
      {attention.length > 0 && (
        <section className="pcard pcard-attention">
          <header className="pcard-head">
            <span className="pcard-name">Needs attention</span>
          </header>
          <div className="pgroup">
          {attention.map((p) => {
            const limits = usage[p.id]
            const message = p.lastError ?? p.hint ?? (limits ? limitsNotice(limits) : null) ?? 'No limits reported.'
            return (
              <div key={p.id} className="attn-row" title={message}>
                <ProviderRing id={p.id} remaining={null} size={14} />
                <span className="attn-name">{p.label}</span>
                <span className="attn-msg">{message}</span>
              </div>
            )
          })}
          </div>
        </section>
      )}
      {detected.length > 0 && (
        <div className="detected">
          Also found: {detected.map((p) => p.label).join(', ')} (no usage limits available)
        </div>
      )}
    </div>
  )
}

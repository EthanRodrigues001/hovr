/**
 * The open notch's main view: one card per provider with its usage windows, then a
 * short list of tools that were detected but cannot show limits.
 */
import { AlertTriangle, ChevronDown, ChevronUp, Pin, RotateCw } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState } from 'react'
import type { AccountStatus } from '../../shared/accounts'
import type { ProviderId, ProviderStatus, UsageLimits, UsageWindow } from '../../shared/usage'
import { PROVIDER_META, remainingTone } from '../lib/providers'
import { rowPercents } from '../lib/windowRow'
import { ProviderLogo } from './ProviderLogo'
import { limitsNotice, worstRemainingPercent } from '../../shared/usageMath'
import { useStore } from '../store/appStore'
import { ProviderRing } from './ProviderRing'
import { RingRow, WindowRow } from './WindowRow'
import { Email } from './settings/Accounts'
import { Skeleton } from './settings/kit'

function ago(iso: string | undefined, now: number): string {
  if (!iso) return ''
  const mins = Math.floor((now - Date.parse(iso)) / 60_000)
  if (!Number.isFinite(mins) || mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ago`
}

/** The least left in any of an account's windows, or null when nothing has been read. */
function lowestLeft(a: AccountStatus): number | null {
  return a.windows.length ? Math.min(...a.windows.map((w) => rowPercents(w.usedPercent).remaining)) : null
}

/** Extra accounts under the main one: the first in full, the rest named on one line until opened. */
function AccountUsage({ accounts, now, rings }: { accounts: AccountStatus[]; now: number; rings: boolean }) {
  const [all, setAll] = useState(false)
  const rest = accounts.slice(1)
  return (
    <>
      {(all ? accounts : accounts.slice(0, 1)).map((a) => {
        const note = !a.signedIn
          ? 'Signed out. Remove it in Settings and add it again.'
          : a.windows.length
            ? a.error && `Showing the last reading. ${a.error}`
            : (a.error ?? 'Limits have not been read yet.')
        return (
          <Fragment key={a.id}>
            <div className="acct">
              <b>{a.label}</b>
              {a.plan && <span>{a.plan}</span>}
              <span className="spacer" />
              {a.email && <Email value={a.email} />}
            </div>
            {a.signedIn &&
              a.windows.map((w) =>
                rings ? (
                  <RingRow key={w.id} window={w} now={now} provider={a.provider} sub="" />
                ) : (
                  <WindowRow key={w.id} window={w} now={now} provider={a.provider} />
                )
              )}
            {note && <div className="acct-note">{note}</div>}
          </Fragment>
        )
      })}
      {rest.length > 0 && (
        <button type="button" className={`acct-more ${rings ? 'rings' : ''}`} aria-expanded={all} onClick={() => setAll(!all)}>
          <span className="acct-lead">
            {all ? <ChevronUp size={11} aria-hidden /> : <ChevronDown size={11} aria-hidden />}
            {all ? 'Show fewer' : `${rest.length} more`}
          </span>
          {!all && (
            <span className="acct-pills">
              {rest.map((a) => {
                const left = a.signedIn ? lowestLeft(a) : null
                const low = !a.signedIn || (left !== null && remainingTone(left) === 'critical')
                return (
                  <span key={a.id} className={`pcard-plan ${low ? 'low' : ''}`}>
                    {/* the ring style counts what is used, the bars what is left */}
                    {a.label} {!a.signedIn ? 'signed out' : left === null ? '–' : rings ? `${100 - left}% used` : `${left}%`}
                  </span>
                )
              })}
            </span>
          )}
        </button>
      )}
    </>
  )
}

/** Puts a tool on the closed notch. Only Mini and Edge glow choose; the other styles show every tool. */
function PinButton({ id, label }: { id: ProviderId; label: string }) {
  const style = useStore((s) => s.settings.collapsedStyle)
  const pinned = useStore((s) => s.settings.pinned)
  const hidden = useStore((s) => s.settings.pillHidden)
  const patch = useStore((s) => s.patchSettings)
  if (style !== 'mini' && style !== 'edge') return null
  const on = pinned.includes(id) && !hidden.includes(id)
  const name = on ? `Unpin ${label} from the closed notch` : `Pin ${label} to the closed notch`
  return (
    <button
      type="button"
      className="pin"
      aria-pressed={on}
      aria-label={name}
      title={name}
      // Pinning also brings back a tool that was switched out of "Tools in the notch".
      onClick={() => void patch(on ? { pinned: pinned.filter((p) => p !== id) } : { pinned: [...pinned.filter((p) => p !== id), id], pillHidden: hidden.filter((p) => p !== id) })}
    >
      <Pin size={12} aria-hidden />
    </button>
  )
}

function ProviderCard({
  status,
  limits,
  accounts,
  now
}: {
  status: ProviderStatus
  limits: UsageLimits | undefined
  accounts: AccountStatus[]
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
    const sub = [status.label, accounts.length > 0 && 'Main', status.plan, group?.replace(' (shared)', '')].filter(Boolean).join(' · ')
    return (
      <section className="pcard">
        <div className="pgroup">
          {windows.map((w, i) => (
            <RingRow
              key={w.id}
              window={short(w)}
              now={now}
              provider={status.id}
              action={i === 0 ? <PinButton id={status.id} label={status.label} /> : undefined}
              sub={i === 0 && resets > 0 ? `${sub} · ${resets} ${resets === 1 ? 'reset' : 'resets'}` : sub}
            />
          ))}
          {stale}
          {accounts.length > 0 && <AccountUsage accounts={accounts} now={now} rings />}
        </div>
      </section>
    )
  }
  return (
    <section className="pcard">
      <header className="pcard-head">
        <ProviderRing id={status.id} remaining={worstRemainingPercent(windows)} size={22} />
        <span className="pcard-name">{status.label}</span>
        {accounts.length > 0 && <span className="pcard-plan">Main</span>}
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
        <PinButton id={status.id} label={status.label} />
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
        {stale}
        {accounts.length > 0 && <AccountUsage accounts={accounts} now={now} rings={false} />}
      </div>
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
  const accounts = useStore((s) => s.accounts)
  const refresh = useStore((s) => s.refresh)
  const refreshing = useStore((s) => s.refreshing)
  const openSettings = useStore((s) => s.openSettings)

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
      // An extra account with limits keeps the card up even when the main sign-in has none.
      live: active.filter((p) => p.supportsLimits && (hasBars(p) || accounts.some((a) => a.provider === p.id && !a.off && a.windows.length > 0))),
      attention: active.filter((p) => p.supportsLimits && !hasBars(p)),
      detected: active.filter((p) => !p.supportsLimits)
    }
  }, [providers, usage, accounts])

  if (providers.length === 0) return <Skeleton rows={3} label="Reading your AI tools…" />

  if (live.length + attention.length + detected.length === 0) {
    return <EmptyState />
  }

  return (
    <div className="usage-list">
      {live.map((p) => (
        <ProviderCard key={p.id} status={p} limits={usage[p.id]} accounts={accounts.filter((a) => a.provider === p.id && !a.off)} now={now} />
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
                <AlertTriangle size={14} aria-hidden style={{ color: 'var(--low)', flex: 'none', marginTop: 1 }} />
                <span className="attn-name">{p.label}</span>
                <span className="attn-msg">{message}</span>
                {p.authState === 'unauthenticated' ? (
                  <button className="btn btn-ghost attn-act" onClick={() => openSettings('providers')}>Sign in</button>
                ) : (
                  <button className="btn btn-ghost attn-act" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? 'Looking…' : 'Retry'}</button>
                )}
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

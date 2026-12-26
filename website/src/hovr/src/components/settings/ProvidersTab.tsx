/**
 * Providers tab: sign-in setup only (limits live in the usage view). Detection is automatic;
 * a tool that is not ready shows the steps to fix it, and every row says what hovr reads.
 */
import { ChevronRight, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { ProviderId, ProviderStatus } from '../../../shared/usage'
import { PROVIDER_SOURCE } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { Switch } from '../ui'
import '../../styles/settingsProviders.css'

type Group = 'ok' | 'warn' | 'detected' | 'missing'

const GROUPS: ReadonlyArray<[Group, string]> = [
  ['ok', 'Connected'],
  ['warn', 'Needs attention'],
  ['detected', 'Detected, no limits'],
  ['missing', 'Not installed']
]

/** How to sign in to each tool that has limits. Commands match the hints in electron/main/providers. */
const SIGN_IN: Partial<Record<ProviderId, { text: string; command?: string }>> = {
  claude: { text: 'Run this in a terminal and sign in', command: 'claude' },
  codex: { text: 'Run this in a terminal and sign in', command: 'codex login' },
  cursor: { text: 'Sign in to Cursor, or run', command: 'cursor-agent login' },
  grok: { text: 'Run this in a terminal and sign in', command: 'grok' },
  antigravity: { text: 'Sign in with your Google account in T3 Code or Gemini CLI' },
  opencode: { text: 'Add your OpenCode Go key in OpenCode (limits need the Go plan)' }
}

function groupOf(p: ProviderStatus, hasBars: boolean, enabled: boolean): Group {
  if (!p.installed) return 'missing'
  if (!p.supportsLimits) return 'detected'
  // A turned-off tool is not read, so having no limits says nothing about its sign-in.
  return hasBars || (!enabled && p.authState === 'authenticated') ? 'ok' : 'warn'
}

function Command({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <span className="pv-cmd">
      <code>{value}</code>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard.writeText(value).then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1200)
          })
        }
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </span>
  )
}

function Row({ p, group, enabled, open, onOpen }: { p: ProviderStatus; group: Group; enabled: boolean; open: boolean; onOpen: () => void }) {
  const disabled = useStore((s) => s.settings.disabledProviders)
  const patchSettings = useStore((s) => s.patchSettings)
  const refresh = useStore((s) => s.refresh)
  const refreshing = useStore((s) => s.refreshing)
  const signIn = SIGN_IN[p.id]
  const signedOut = p.authState !== 'authenticated'

  const sub = !enabled
    ? 'Turned off'
    : group === 'ok'
      ? p.stale
        ? 'Last read failed'
        : ([p.account, p.plan].filter(Boolean).join(' · ') || 'Signed in')
      : group === 'warn'
        ? (p.lastError ?? 'Sign-in needed')
        : group === 'detected'
          ? (p.hint ?? 'Installed. Nothing to read.')
          : 'Not on this PC'

  const toggle = (on: boolean) => void patchSettings({ disabledProviders: on ? disabled.filter((id) => id !== p.id) : [...new Set([...disabled, p.id])] })

  return (
    <div className={`pv-item pv-${group} ${open ? 'open' : ''}`}>
      <div className="pv-head">
        <button type="button" className="pv-main" onClick={onOpen} aria-expanded={open}>
          <ProviderLogo id={p.id} size={22} />
          <span>
            <b>{p.label}</b>
            <small>{sub}</small>
          </span>
        </button>
        {p.installed && <Switch checked={enabled} onChange={toggle} label={`Show ${p.label}`} />}
        <ChevronRight size={14} className="pv-chev" aria-hidden />
      </div>
      {open && (
        <div className="pv-body">
          {(group === 'warn' || group === 'missing') && signIn && (
            <ol>
              {group === 'missing' && <li>Install {p.label}</li>}
              {group === 'warn' && !signedOut ? (
                <li>Open {p.label} once so it refreshes its sign-in</li>
              ) : (
                <li>
                  {signIn.text}
                  {signIn.command && <Command value={signIn.command} />}
                </li>
              )}
              <li>
                Come back and{' '}
                <button type="button" className="pv-link" onClick={() => void refresh()} disabled={refreshing}>
                  {refreshing ? 'checking…' : 'check again'}
                </button>
              </li>
            </ol>
          )}
          <p>{PROVIDER_SOURCE[p.id]}</p>
        </div>
      )}
    </div>
  )
}

export function ProvidersTab() {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)
  const disabled = useStore((s) => s.settings.disabledProviders)
  const refreshing = useStore((s) => s.refreshing)
  const refresh = useStore((s) => s.refresh)
  const [open, setOpen] = useState<ProviderId | null>(null)

  // From the setting, not from p.enabled: that only changes after the next (slow, networked) refresh.
  const rows = providers.map((p) => {
    const enabled = !disabled.includes(p.id)
    return { p, enabled, group: groupOf(p, (usage[p.id]?.windows.length ?? 0) > 0, enabled) }
  })

  return (
    <div className="pv">
      <h2 className="pv-sr">Providers</h2>
      <div className="pv-top">
        <small>Found automatically. Nothing to paste.</small>
        <button type="button" className="btn" onClick={() => void refresh()} disabled={refreshing}>
          <RefreshCw size={12} className={refreshing ? 'spin-icon' : ''} />
          Scan again
        </button>
      </div>
      {GROUPS.map(([group, title]) => {
        const list = rows.filter((r) => r.group === group)
        if (list.length === 0) return null
        return (
          <section key={group}>
            <h3 className={`pv-${group}`}>
              {title} <span>{list.length}</span>
            </h3>
            <div className="pv-group">
              {list.map((r) => (
                <Row key={r.p.id} {...r} open={open === r.p.id} onOpen={() => setOpen(open === r.p.id ? null : r.p.id)} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

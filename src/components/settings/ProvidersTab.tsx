/**
 * Providers tab: sign-in setup only (limits live in the usage view). Detection is automatic;
 * a tool that is not ready shows the steps to fix it, and every row says what hovr reads.
 */
import { ChevronRight, RefreshCw } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { INSTALL_SCRIPTS } from '../../../shared/installers'
import { isAccountProvider, type AccountProvider } from '../../../shared/accounts'
import type { ProviderId, ProviderStatus } from '../../../shared/usage'
import { useInstall } from '../../hooks/useInstall'
import { PROVIDER_SOURCE } from '../../lib/providers'
import { AccountRow, AddAccount, AddRow, Email } from './Accounts'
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
  antigravity: { text: 'Run this in a terminal and sign in', command: 'agy' },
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

type Installer = ReturnType<typeof useInstall>

function Row({ p, group, enabled, open, onOpen, installer }: { p: ProviderStatus; group: Group; enabled: boolean; open: boolean; onOpen: () => void; installer: Installer }) {
  const installing = installer.busy.has(p.id)
  const failed = p.installable ? installer.failed[p.id] : undefined
  const disabled = useStore((s) => s.settings.disabledProviders)
  const patchSettings = useStore((s) => s.patchSettings)
  const refresh = useStore((s) => s.refresh)
  const refreshing = useStore((s) => s.refreshing)
  const signIn = SIGN_IN[p.id]
  const signedOut = p.authState !== 'authenticated'

  // Under "Not installed" the group already says it, so the row stays quiet.
  const sub: ReactNode = installing ? (
    'Installing. This can take a few minutes.'
  ) : failed ? (
    failed
  ) : !enabled ? (
    'Turned off'
  ) : group === 'ok' ? (
    p.stale ? (
      'Last read failed'
    ) : p.account || p.plan ? (
      <>
        {p.account && <Email value={p.account} />}
        {p.account && p.plan && ' · '}
        {p.plan}
      </>
    ) : (
      'Signed in'
    )
  ) : group === 'warn' ? (
    (p.lastError ?? 'Sign-in needed')
  ) : group === 'detected' ? (
    (p.hint ?? 'Installed. Nothing to read.')
  ) : null

  const toggle = (on: boolean) => void patchSettings({ disabledProviders: on ? disabled.filter((id) => id !== p.id) : [...new Set([...disabled, p.id])] })

  return (
    <div className={`pv-item pv-${group} ${open ? 'open' : ''}`}>
      <div className="pv-head">
        <button type="button" className="pv-main" onClick={onOpen} aria-expanded={open}>
          <ProviderLogo id={p.id} size={18} />
          <b>{p.label}</b>
        </button>
        <small className="pv-sub" onClick={onOpen}>
          {sub}
        </small>
        {installing ? (
          <span className="pv-spin" aria-hidden />
        ) : (
          p.installable && (
            <button type="button" className="pv-install" onClick={() => void installer.install(p.id)}>
              {failed ? 'Try again' : 'Install'}
            </button>
          )
        )}
        {p.installed && <Switch checked={enabled} onChange={toggle} label={`Show ${p.label}`} />}
        <ChevronRight size={14} className="pv-chev" aria-hidden />
      </div>
      {open && (
        <div className="pv-body">
          {p.installable && (
            <p>
              Install runs this in PowerShell:
              <Command value={INSTALL_SCRIPTS[p.id] ?? ''} />
            </p>
          )}
          {!p.installable && (group === 'warn' || group === 'missing') && signIn && (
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
  const installer = useInstall()

  const accounts = useStore((s) => s.accounts)
  const [adding, setAdding] = useState<AccountProvider | null>(null)
  const [openAccount, setOpenAccount] = useState<string | null>(null)

  // From the setting, not from p.enabled: that only changes after the next (slow, networked) refresh.
  const rows = providers.map((p) => {
    const enabled = !disabled.includes(p.id)
    return { p, enabled, group: groupOf(p, (usage[p.id]?.windows.length ?? 0) > 0, enabled) }
  })

  const addable = providers.filter((p) => isAccountProvider(p.id) && p.installed)
  const first = GROUPS.find(([group]) => rows.some((r) => r.group === group))?.[0]
  const actions = (
    <span className="pv-acts">
      <button type="button" className="pv-icon" onClick={() => void refresh()} disabled={refreshing} aria-label="Scan again" title="Scan again">
        <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
      </button>
      {addable.length > 0 && <AddAccount tools={addable} onPick={setAdding} />}
    </span>
  )

  return (
    <div className="pv">
      <h2 className="pv-sr">Providers</h2>
      {GROUPS.map(([group, title]) => {
        const list = rows.filter((r) => r.group === group)
        if (list.length === 0) return null
        const extra = accounts.filter((a) => list.some((r) => r.p.id === a.provider))
        return (
          <section key={group}>
            <div className="pv-title">
              <h3>
                {title} <span>{list.length + extra.length}</span>
              </h3>
              {group === first && actions}
            </div>
            <div className="pv-group">
              {list.map((r) => (
                <Fragment key={r.p.id}>
                  <Row {...r} installer={installer} open={open === r.p.id} onOpen={() => setOpen(open === r.p.id ? null : r.p.id)} />
                  {accounts
                    .filter((a) => a.provider === r.p.id)
                    .map((a) => (
                      <AccountRow key={a.id} a={a} tool={r.p.label} open={openAccount === a.id} onOpen={() => setOpenAccount(openAccount === a.id ? null : a.id)} />
                    ))}
                  <AddRow provider={r.p.id} tool={r.p.label} naming={adding === r.p.id} onDone={() => setAdding(null)} />
                </Fragment>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

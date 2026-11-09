/**
 * Providers tab: every tool hovr knows about, its detected state, an on/off switch,
 * a "Test" action, and (expandable) exactly what it reads and where it talks.
 * Detection is automatic; there is nothing to "add".
 */
import { ChevronDown, FlaskConical, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { ProviderStatus } from '../../../shared/usage'
import { worstRemainingPercent } from '../../../shared/usageMath'
import { PROVIDER_SOURCE } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderRing } from '../ProviderRing'
import { SegmentBar } from '../analytics/SegmentBar'
import { Switch } from '../ui'
import { Card, Page, Sec } from './kit'

type Tone = 'ok' | 'warn' | 'muted'

function describe(p: ProviderStatus, hasBars: boolean): { tone: Tone; text: string } {
  if (!p.installed) return { tone: 'muted', text: 'Not installed' }
  if (!p.supportsLimits) return { tone: 'muted', text: 'Detected · no usage limits available' }
  if (hasBars) {
    const parts = ['Connected', p.plan].filter(Boolean)
    return { tone: p.stale ? 'warn' : 'ok', text: parts.join(' · ') + (p.stale ? ' · last read failed' : '') }
  }
  if (p.authState === 'unauthenticated') return { tone: 'warn', text: p.hint ?? 'Sign-in needed' }
  return { tone: 'warn', text: p.lastError ?? p.hint ?? 'No limits reported' }
}

function ProviderRow({ p }: { p: ProviderStatus }) {
  const usage = useStore((s) => s.usage[p.id])
  const patchSettings = useStore((s) => s.patchSettings)
  const disabled = useStore((s) => s.settings.disabledProviders)
  const refresh = useStore((s) => s.refresh)
  const pushToast = useStore((s) => s.pushToast)
  const [open, setOpen] = useState(false)
  const [testing, setTesting] = useState(false)

  // From the setting, not from p.enabled: that only changes after the next (slow, networked) refresh.
  const enabled = !disabled.includes(p.id)
  const hasBars = (usage?.windows.length ?? 0) > 0
  const { tone, text } = describe(p, hasBars)

  const toggle = (enabled: boolean) => {
    const next = enabled ? disabled.filter((id) => id !== p.id) : [...new Set([...disabled, p.id])]
    void patchSettings({ disabledProviders: next })
  }

  const test = async () => {
    setTesting(true)
    try {
      await refresh()
      const state = useStore.getState()
      const status = state.providers.find((x) => x.id === p.id)
      const windows = state.usage[p.id]?.windows ?? []
      const worst = worstRemainingPercent(windows)
      const id = `test-${p.id}`
      if (windows.length > 0 && !status?.stale) {
        state.pushToast({ id, tone: 'info', message: `${p.label}: ${worst}% left on the tightest limit.` })
      } else {
        state.pushToast({ id, tone: 'error', message: `${p.label}: ${status?.lastError ?? status?.hint ?? 'no limits reported'}` })
      }
    } catch {
      pushToast({ id: `test-${p.id}`, tone: 'error', message: `${p.label}: test failed.` })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className={`k-prov-wrap ${p.installed ? '' : 'prow-missing'}`}>
      <div className={`k-prov ${enabled ? '' : 'off'}`}>
        <ProviderRing id={p.id} remaining={hasBars ? worstRemainingPercent(usage!.windows) : null} size={22} />
        <div className="k-t">
          <b>{p.label}</b>
          <small className={`prow-status tone-${tone}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className={`k-dot ${tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : ''}`} />
            {text}
          </small>
        </div>
        {p.installed && p.supportsLimits && (
          <button className="btn btn-ghost" onClick={() => void test()} disabled={testing || !enabled} title="Read limits now">
            {testing ? <RefreshCw size={13} className="spin-icon" /> : <FlaskConical size={13} />}
            Test
          </button>
        )}
        {p.installed && <Switch checked={enabled} onChange={toggle} label={`Show ${p.label}`} />}
        <button className="k-iconbtn" onClick={() => setOpen(!open)} aria-label="Details" aria-expanded={open}>
          <ChevronDown size={14} className={`k-chev ${open ? 'open' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="k-detail">
          <p>{PROVIDER_SOURCE[p.id]}</p>
          {p.lastError && <p className="tone-warn">Last message: {p.lastError}</p>}
          {p.hint && !p.lastError && <p>{p.hint}</p>}
        </div>
      )}
    </div>
  )
}

export function ProvidersTab() {
  const providers = useStore((s) => s.providers)
  const usage = useStore((s) => s.usage)
  const refreshing = useStore((s) => s.refreshing)
  const refresh = useStore((s) => s.refresh)

  const has = (p: ProviderStatus) => (usage[p.id]?.windows.length ?? 0) > 0
  const connected = providers.filter((p) => p.installed && p.supportsLimits && has(p))
  const attention = providers.filter((p) => p.installed && p.supportsLimits && !has(p))
  const detected = providers.filter((p) => p.installed && !p.supportsLimits)
  const missing = providers.filter((p) => !p.installed)

  const group = (title: string, list: ProviderStatus[]) =>
    list.length > 0 && (
      <>
        <Sec>
          {title} · {list.length}
        </Sec>
        <Card>
          {list.map((p) => (
            <ProviderRow key={p.id} p={p} />
          ))}
        </Card>
      </>
    )

  return (
    <Page
      title="Providers"
      sub="hovr finds supported AI tools on this PC and reads their usage automatically. No keys to paste."
      right={
        <button className="btn" onClick={() => void refresh()} disabled={refreshing}>
          <RefreshCw size={13} className={refreshing ? 'spin-icon' : ''} />
          Rescan
        </button>
      }
    >
      <SegmentBar
        hideEmpty
        segments={[
          { label: 'Connected', value: connected.length, color: '#3f9d6b' },
          { label: 'Need attention', value: attention.length, color: '#b8892f' },
          { label: 'Detected, no limits', value: detected.length, color: '#7c8594' },
          { label: 'Not installed', value: missing.length, color: '#3f3f46' }
        ]}
      />
      {group('Connected', connected)}
      {group('Needs attention', attention)}
      {group('Detected, no limits', detected)}
      {group('Not installed', missing)}
    </Page>
  )
}

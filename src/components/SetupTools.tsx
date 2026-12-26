/**
 * The setup window's "Your tools" step: what was found, an Install button for a missing command
 * line, and the sign-in command for one that is signed out.
 */
import { useState } from 'react'
import type { ProviderId, ProviderStatus } from '../../shared/usage'
import { useInstall } from '../hooks/useInstall'
import { SIGN_IN_COMMAND } from '../lib/providers'
import { ProviderLogo } from './ProviderLogo'

/** Tools worth a row: they report limits, and they are either here or HOVR can install them. */
export const toolRows = (providers: ProviderStatus[]): ProviderStatus[] => {
  const rank = (p: ProviderStatus): number => (p.installable ? 2 : p.authState === 'authenticated' ? 0 : 1)
  return providers.filter((p) => p.supportsLimits && (p.installed || p.installable)).sort((a, b) => rank(a) - rank(b))
}

export function SetupTools({ rows }: { rows: ProviderStatus[] }) {
  const { busy, failed, install } = useInstall()
  const [copied, setCopied] = useState<ProviderId | null>(null)

  const copy = (id: ProviderId, command: string): void => {
    void navigator.clipboard.writeText(command).then(() => {
      setCopied(id)
      window.setTimeout(() => setCopied(null), 1200)
    })
  }

  return (
    <div className="ob-card">
      {rows.map((p) => {
        const installing = busy.has(p.id)
        const ready = !p.installable && p.authState === 'authenticated'
        const command = SIGN_IN_COMMAND[p.id]
        const signedOut = !p.installable && p.authState === 'unauthenticated'
        const sub = installing
          ? 'Installing. This can take a few minutes.'
          : (failed[p.id] ??
            (p.installable
              ? 'Not on this PC'
              : ready
                ? ['Signed in', p.plan].filter(Boolean).join(' · ')
                : signedOut
                  ? command
                    ? `Run ${command} to sign in`
                    : 'Sign in inside the app'
                  : 'Checking…'))
        return (
          <div key={p.id} className={`ob-m ob-tool ${ready ? 'on' : ''}`}>
            <ProviderLogo id={p.id} size={22} />
            <span className="ob-t" aria-live="polite">
              <b>{p.label}</b>
              <small>{sub}</small>
            </span>
            {installing ? (
              <span className="ob-spin" aria-hidden />
            ) : p.installable ? (
              <button className="ob-pill" onClick={() => void install(p.id)}>
                {failed[p.id] ? 'Try again' : 'Install'}
              </button>
            ) : ready ? (
              <span className="ob-tick" aria-hidden />
            ) : signedOut && command ? (
              <button className="ob-pill dim" onClick={() => copy(p.id, command)}>
                {copied === p.id ? 'Copied' : 'Copy'}
              </button>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

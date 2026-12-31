/** Extra accounts on the Providers page: the add menu, the sign-in row and each account's row. */
import { ChevronRight, Copy, Plus } from 'lucide-react'
import { useState } from 'react'
import type { AccountProvider, AccountStatus } from '../../../shared/accounts'
import type { ProviderId, ProviderStatus } from '../../../shared/usage'
import { edge } from '../../lib/edge'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { Switch } from '../ui'

/** Blurred until clicked, so screenshots and screen shares do not show it. */
export function Email({ value }: { value: string }) {
  const [shown, setShown] = useState(false)
  return (
    <button
      type="button"
      className={`pv-email ${shown ? 'shown' : ''}`}
      aria-label={shown ? 'Hide email' : 'Show email'}
      onClick={(e) => {
        e.stopPropagation()
        setShown(!shown)
      }}
    >
      {value}
    </button>
  )
}

export function AddAccount({ tools, onPick }: { tools: ProviderStatus[]; onPick: (id: AccountProvider) => void }) {
  const [open, setOpen] = useState(false)
  const busy = useStore((s) => !!s.pendingAccount)
  return (
    <span className="pv-acts" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button type="button" className="pv-add" aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)}>
        <Plus size={12} aria-hidden />
        Add account
      </button>
      {open && (
        <span className="pv-menu">
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setOpen(false)
                onPick(t.id as AccountProvider)
              }}
            >
              <ProviderLogo id={t.id} size={13} />
              {t.label}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

/** The row under a tool while an account is being named, is signing in, or failed to. */
export function AddRow({ provider, tool, naming, onDone }: { provider: ProviderId; tool: string; naming: boolean; onDone: () => void }) {
  const pending = useStore((s) => (s.pendingAccount?.provider === provider ? s.pendingAccount : undefined))
  const [label, setLabel] = useState('')
  const [key, setKey] = useState('')
  const byKey = provider === 'opencode'
  const [failed, setFailed] = useState('')
  const [copied, setCopied] = useState(false)
  if (!naming && !pending && !failed) return null

  const signIn = async (): Promise<void> => {
    const name = label.trim()
    if (!name || (byKey && !key.trim())) return
    setLabel('')
    setKey('')
    onDone()
    const res = await edge.addAccount(provider as AccountProvider, name, byKey ? key.trim() : undefined).catch(() => ({ ok: false, message: 'Sign-in could not start.' }))
    if (!res.ok) setFailed(res.message ?? '')
  }

  return (
    <form
      className="pv-head pv-new"
      onSubmit={(e) => {
        e.preventDefault()
        void signIn()
      }}
    >
      <ProviderLogo id={provider} size={18} />
      <b>
        {tool} {pending && <em className="pv-tag">{pending.label}</em>}
      </b>
      {pending ? (
        <>
          <span className="pv-spin" aria-hidden />
          <small role="status">{byKey ? 'Checking the key' : 'Waiting for your browser'}</small>
          {!byKey && <span className="pv-end">
            <button type="button" onClick={() => void edge.cancelAccount()}>
              Cancel
            </button>
            <button
              type="button"
              className="pv-pill"
              onClick={() =>
                void edge
                  .accountCommand()
                  .then((c) => navigator.clipboard.writeText(c))
                  .then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1200)
                  })
              }
            >
              <Copy size={11} aria-hidden /> {copied ? 'Copied' : 'Copy command'}
            </button>
          </span>}
        </>
      ) : naming ? (
        <>
          <input autoFocus name="account-name" autoComplete="off" spellCheck={false} maxLength={24} placeholder="Name, e.g. Work" aria-label="Account name" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onDone()} />
          {byKey && <input type="password" name="account-key" autoComplete="off" spellCheck={false} placeholder="Paste Go key" aria-label="OpenCode Go key" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onDone()} />}
          <span className="pv-end">
            <button type="button" onClick={onDone}>
              Cancel
            </button>
            <button type="submit" className="pv-go" disabled={!label.trim() || (byKey && !key.trim())}>
              {byKey ? 'Add' : 'Sign in'}
            </button>
          </span>
        </>
      ) : (
        <>
          <small role="alert">{failed}</small>
          <span className="pv-end">
            <button type="button" onClick={() => setFailed('')}>
              Dismiss
            </button>
          </span>
        </>
      )}
    </form>
  )
}

export function AccountRow({ a, tool, open, onOpen }: { a: AccountStatus; tool: string; open: boolean; onOpen: () => void }) {
  const [name, setName] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const limits = a.windows.map((w) => `${w.label} ${Math.round(w.usedPercent)}% used`).join(' · ')

  return (
    <div className={`pv-item ${open ? 'open' : ''}`}>
      <div className="pv-head">
        <button type="button" className="pv-main" onClick={onOpen} aria-expanded={open}>
          <ProviderLogo id={a.provider} size={18} />
          <b>
            {tool} <em className="pv-tag">{a.label}</em>
          </b>
        </button>
        <small className="pv-sub" onClick={onOpen}>
          {a.off ? (
            'Turned off'
          ) : !a.signedIn ? (
            'Sign-in needed'
          ) : a.email || a.plan ? (
            <>
              {a.email && <Email value={a.email} />}
              {a.email && a.plan && ' · '}
              {a.plan}
            </>
          ) : (
            'Signed in'
          )}
        </small>
        <Switch checked={!a.off} onChange={(on: boolean) => void edge.updateAccount(a.id, { off: !on })} label={`Read ${tool} ${a.label}`} />
        <ChevronRight size={14} className="pv-chev" aria-hidden />
      </div>
      {open &&
        (name !== null ? (
          <form
            className="pv-acct"
            onSubmit={(e) => {
              e.preventDefault()
              void edge.updateAccount(a.id, { label: name })
              setName(null)
            }}
          >
            <p>
              <input autoFocus name="account-name" autoComplete="off" spellCheck={false} maxLength={24} aria-label="Account name" value={name} onChange={(e) => setName(e.target.value)} />
            </p>
            <button type="button" onClick={() => setName(null)}>
              Cancel
            </button>
            <button type="submit">Save</button>
          </form>
        ) : removing ? (
          <div className="pv-acct">
            <p>Remove this account? Its sign-in in HOVR is deleted.</p>
            <button type="button" onClick={() => setRemoving(false)}>
              Cancel
            </button>
            <button type="button" className="pv-danger" onClick={() => void edge.removeAccount(a.id)}>
              Remove
            </button>
          </div>
        ) : (
          <div className="pv-acct">
            <p>
              {!a.signedIn ? 'Signed out. Remove it and add it again.' : limits || a.error || 'Limits have not been read yet.'}
              {a.provider === 'cursor' && ' HOVR asks Cursor’s dashboard with this sign-in.'}
            </p>
            <button type="button" onClick={() => setName(a.label)}>
              Rename
            </button>
            <button type="button" className="pv-danger" onClick={() => setRemoving(true)}>
              Remove
            </button>
          </div>
        ))}
    </div>
  )
}

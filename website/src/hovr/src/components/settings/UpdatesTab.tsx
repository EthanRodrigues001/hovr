/**
 * Updates page: the running version, what the updater is doing, a manual check, and what changed in each version.
 * HOVR checks on its own at startup and every 4 hours.
 */
import { ChevronRight } from 'lucide-react'
import { useStore } from '../../store/appStore'
import { Logo } from '../Logo'
import { CHANGELOG } from './changelog'
import '../../styles/settingsInfo.css'

export function UpdatesTab() {
  const version = useStore((s) => s.version)
  const status = useStore((s) => s.updateStatus)
  const check = useStore((s) => s.checkForUpdates)
  const install = useStore((s) => s.installUpdate)

  const line =
    status.phase === 'ready'
      ? `Version ${status.version} is downloaded and ready.`
      : status.phase === 'downloading'
        ? `Downloading version ${status.version ?? ''}…`
        : status.phase === 'checking'
          ? 'Checking for updates…'
          : status.phase === 'error'
            ? 'Could not reach GitHub. Try again in a moment.'
            : 'You are on the latest version.'

  return (
    <div className="si">
      <h2 className="si-sr">Updates</h2>
      <section className="si-card">
        <div className="si-hero">
          <span className="si-mark" aria-hidden>
            <Logo size={28} />
          </span>
          <span className="si-t">
            <b>Version {version || '…'}</b>
            <small role="status">{line}</small>
          </span>
          {status.phase === 'ready' ? (
            <button className="si-btn pri" onClick={() => void install()}>
              Restart to update
            </button>
          ) : (
            <button className="si-btn" disabled={status.phase === 'checking' || status.phase === 'downloading'} onClick={() => void check()}>
              Check for updates
            </button>
          )}
        </div>
      </section>

      <h3 className="si-h">What’s new</h3>
      <section className="si-card si-log">
        {CHANGELOG.map((r, i) => (
          <details key={r.version} name="changelog" open={i === 0}>
            <summary>
              <span className="si-ver">{r.version}</span>
              <b>{r.title}</b>
              {r.version === version && <em>Installed</em>}
              <small>{r.date}</small>
              <ChevronRight size={14} aria-hidden />
            </summary>
            <ul>
              {r.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </div>
  )
}

/**
 * The one empty and loading card every Analytics tab shows. Both are the same height, so
 * the panel does not jump when the data lands.
 */
import type { LucideIcon } from 'lucide-react'
import type { ProviderId } from '../../../shared/usage'
import { PROVIDER_META } from '../../lib/providers'
import { useStore } from '../../store/appStore'
import { ProviderLogo } from '../ProviderLogo'
import { ChartLoading } from './ChartLoading'

/** Tools HOVR can read limits from. */
const READABLE: ProviderId[] = ['claude', 'codex', 'antigravity', 'cursor', 'grok', 'opencode']
const GHOST = 'M0 74C90 74 110 40 210 40S330 84 440 84 560 22 680 22 800 64 880 64 950 30 1000 30'

export function Blank({ icon: Icon, title, text, connect }: { icon: LucideIcon; title: string; text: string; connect?: boolean }) {
  const openSettings = useStore((s) => s.openSettings)
  return (
    <div className="as-card bl">
      <svg className="bl-ghost" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden>
        <path d={`${GHOST}V100H0Z`} />
        <path d={GHOST} />
      </svg>
      <div className="bl-mid">
        <span className="bl-tile">
          <Icon size={20} />
        </span>
        <h2>{title}</h2>
        <p>{text}</p>
        {connect && (
          <>
            <button type="button" className="bl-cta" onClick={() => openSettings('providers')}>
              Connect a tool
            </button>
            <span className="bl-tools" aria-label={`Works with ${READABLE.map((id) => PROVIDER_META[id].short).join(', ')}`}>
              {READABLE.map((id) => (
                <span key={id} title={PROVIDER_META[id].short}>
                  <ProviderLogo id={id} size={13} />
                </span>
              ))}
            </span>
          </>
        )}
      </div>
    </div>
  )
}

export function Waiting({ label = 'Reading your limits' }: { label?: string }) {
  return (
    <div className="as-card bl">
      <ChartLoading label={label} />
    </div>
  )
}

import { ProviderLogo } from '@/hovr/src/components/ProviderLogo'
import { PROVIDER_META } from '@/hovr/src/lib/providers'
import type { ProviderId } from '@/hovr/shared/usage'
import { SectionHeading } from '../SectionHeading'
import { Reveal } from '../Reveal'

/** Tools with live limits: how each one signs in (from the app's own hints), a fixed tilt and a stagger so the row isn't a grid. */
const LIVE: Array<{ id: ProviderId; name: string; how: string; tilt: number; drop: number }> = [
  { id: 'claude', name: 'Claude Code', how: 'claude', tilt: -6, drop: 0 },
  { id: 'codex', name: 'Codex CLI', how: 'codex login', tilt: 5, drop: 14 },
  { id: 'cursor', name: 'Cursor', how: 'cursor-agent login', tilt: -4, drop: 4 },
  { id: 'antigravity', name: 'Antigravity', how: 'Google sign-in', tilt: 6, drop: 16 },
  { id: 'grok', name: 'Grok Build', how: 'grok', tilt: -5, drop: 2 },
  { id: 'opencode', name: 'OpenCode', how: 'Go plan', tilt: 4, drop: 12 }
]
const DETECTED: ProviderId[] = ['gemini', 'copilot', 'devin', 'droid', 'muse', 'pi', 'fx']

/** A rounded app-icon badge: lit from the top, with a glow of the tool's own colour behind the logo. `keep-dark` so logos keep their dark-theme colours. */
function Badge({ id, size, radius, logo = 0.5 }: { id: ProviderId; size: number; radius: number; logo?: number }) {
  const accent = PROVIDER_META[id].accent
  return (
    <span
      className="keep-dark relative inline-flex items-center justify-center overflow-hidden"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: 'linear-gradient(165deg, #2b2b30 0%, #121214 55%, #08080a 100%)',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.09), inset 0 1px 0 rgba(255,255,255,0.16)'
      }}
    >
      <span aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 58%, ${accent}40 0%, transparent 62%)` }} />
      <span aria-hidden className="absolute inset-x-0 top-0 h-1/2" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.09), transparent)' }} />
      <span className="relative">
        <ProviderLogo id={id} size={Math.round(size * logo)} />
      </span>
    </span>
  )
}

/** Open layout, no card: tilted staggered app badges for the six with live limits, small badges for the detect-only ones. */
export function ToolsSection() {
  return (
    <section id="tools" className="relative mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 py-6 md:py-8">
      <SectionHeading title="Plugs into the tools you already use." text="Keep signing in as you always do. HOVR reads the limits from the tools." align="center" />

      <div className="mx-auto mt-7 grid max-w-[420px] grid-cols-3 justify-items-center gap-x-3 gap-y-8 lg:flex lg:max-w-none lg:justify-center lg:gap-x-5 lg:gap-y-6">
        {LIVE.map(({ id, name, how, tilt, drop }, i) => (
          <Reveal key={id} delay={i * 0.06}>
            <div className="flex w-[118px] flex-col items-center text-center lg:mt-[var(--drop)]" style={{ '--drop': `${drop}px` } as React.CSSProperties}>
              <span className="inline-block lg:[transform:rotate(var(--tilt))]" style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}>
                <Badge id={id} size={64} radius={20} />
              </span>
              <p className="mt-3 text-[14px] font-semibold tracking-[-0.01em] text-foreground">{name}</p>
              <p className="mt-0.5 font-mono text-[11.5px] text-foreground/70">{how}</p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal delay={0.2} className="mx-auto mt-8 flex w-fit flex-wrap items-center justify-center gap-x-5 gap-y-2 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-6 max-sm:gap-y-3 max-sm:[&>span:first-child]:col-span-2 max-sm:[&>span:first-child]:justify-self-center max-sm:[&>span:last-child]:col-span-2 max-sm:[&>span:last-child]:justify-self-center">
        <span className="mr-1 text-[13px] text-foreground/70">Also detected:</span>
        {DETECTED.map((id) => (
          <span key={id} className="inline-flex h-[30px] items-center gap-2 text-[13px] font-medium text-foreground/70">
            {/* plain text and icon, no pill: they are a list, not buttons */}
            <Badge id={id} size={26} radius={7} logo={0.58} />
            {id === 'gemini' ? 'Gemini CLI' : PROVIDER_META[id].short}
          </span>
        ))}
      </Reveal>
    </section>
  )
}

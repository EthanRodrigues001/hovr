'use client'

import { ArrowUpRight } from 'lucide-react'
import { useEffect } from 'react'
import { useChips } from '@/hovr/src/components/Notch'
import { useStore } from '@/hovr/src/store/appStore'
import { REPO } from '@/lib/site'
import { PressLink } from '../PressLink'
import { RealNotch } from '../RealNotch'
import { Reveal } from '../Reveal'
import { WindowsIcon } from '../WindowsIcon'

const HAND = { fontFamily: 'var(--font-hand)' } as const

/** The real closed notch, hanging from the card's top edge. */
function TopNotch() {
  const chips = useChips().filter((c) => ['claude', 'codex', 'antigravity'].includes(c.status.id))
  return <RealNotch chips={chips} className="absolute left-1/2 top-0 -translate-x-1/2" />
}

/** Closing panel: a notch to hover, the one-line setup, the download. */
export function InstallHero({ version, downloadUrl, sizeMb }: { version: string; downloadUrl: string; sizeMb: number | null }) {
  useEffect(() => {
    if (!useStore.getState().hydrated) void useStore.getState().hydrate()
  }, [])
  return (
    <div id="privacy" className="sc relative overflow-hidden rounded-[30px] bg-white/[0.03]">
      <Reveal className="relative px-5 pb-5 pt-[54px] text-center">
        <TopNotch />
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-[4px] hidden md:block text-foreground/70">
          <svg width="56" height="24" viewBox="0 0 56 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-[120px] top-[10px]">
            <path d="M54 16 C 36 20, 18 16, 6 8" />
            <path d="M2 16 L6 7 L15 9" />
          </svg>
          <span className="absolute left-[182px] top-[14px] whitespace-nowrap text-[22px] leading-none max-lg:top-[16px] max-lg:text-[18px]" style={HAND}>limits and voice live here</span>
        </div>
        <h2 className="mx-auto max-w-[16em] text-balance text-[clamp(1.9rem,3vw,3.75rem)] font-bold leading-[1.04] tracking-[-0.05em] text-foreground">
          Install it.{' '}
          <span className="whitespace-nowrap">Then glance up.</span>
        </h2>
        <p className="mx-auto mt-2.5 max-w-[30em] text-[clamp(0.95rem,1.1vw,1.25rem)] leading-[1.45] text-foreground/60">
          Download, run the installer, and your limits sit up top. Voice typing runs on your PC; local text-to-speech is coming soon.
        </p>

        <div className="mt-4 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <PressLink href={downloadUrl} className="inline-flex h-11 items-center gap-2.5 rounded-full bg-foreground px-7 text-[15px] font-semibold text-background">
            <WindowsIcon size={17} />
            Download for Windows
          </PressLink>
          <a href={REPO} className="group inline-flex h-11 items-center gap-2 px-3 text-[15px] font-medium text-foreground/65 transition-colors hover:text-foreground">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>
            <span className="underline decoration-foreground/25 underline-offset-[5px] transition-colors group-hover:decoration-foreground">View on GitHub</span>
            <ArrowUpRight size={14} className="text-foreground/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
          </a>
        </div>
        <p className="mt-2 text-[13px] text-foreground/65">
          v{version} · Windows 11 x64 · no admin rights{sizeMb ? ` · ${sizeMb} MB` : ''} · no telemetry
        </p>
        <p className="mx-auto mt-2 text-[21px] leading-none text-foreground/70" style={HAND}>
          Windows warns you? Click “More info”, then “Run anyway”. It only asks once.
        </p>
      </Reveal>
    </div>
  )
}

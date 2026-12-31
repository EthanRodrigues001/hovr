'use client'

import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { WindowsIcon } from '@/components/WindowsIcon'
import { Logo } from '@/hovr/src/components/Logo'

const FLARE = 10
const LINKS = [
  ['Demo', '#demo'],
  ['Features', '#features'],
  ['Tools', '#tools'],
  ['Install', '#install'],
  ['Privacy', '#privacy']
] as const

function Flare({ side }: { side: 'l' | 'r' }) {
  return (
    <span className="pointer-events-none absolute top-0" style={side === 'l' ? { right: '100%' } : { left: '100%' }}>
      <svg width={FLARE} height={FLARE} viewBox={`0 0 ${FLARE} ${FLARE}`} className="block">
        <path
          d={side === 'l' ? `M0 0 H${FLARE} V${FLARE} A${FLARE} ${FLARE} 0 0 0 0 0 Z` : `M${FLARE} 0 H0 V${FLARE} A${FLARE} ${FLARE} 0 0 1 ${FLARE} 0 Z`}
          fill="#000"
        />
      </svg>
    </span>
  )
}

/** A navbar drawn as the HOVR notch: black, hanging from the top edge, with the inverse corners. */
export function NotchNav({ downloadUrl, links = LINKS }: { downloadUrl: string; links?: ReadonlyArray<readonly [string, string]> }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('')
  useEffect(() => {
    const els = links.map(([, h]) => h.startsWith('#') && document.getElementById(h.slice(1))).filter((e): e is HTMLElement => !!e)
    // a band just under the nav: the section crossing it is the one in view
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-20% 0px -75% 0px' })
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [links])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center">
      <div aria-hidden className="absolute top-0 h-16 w-[min(760px,92vw)] bg-[radial-gradient(ellipse_100%_100%_at_50%_0%,rgba(255,255,255,0.22),transparent_72%)] blur-md" />
      <nav
        className="nav-drop pointer-events-auto relative flex h-[46px] max-w-[calc(100vw-40px)] items-center gap-1 rounded-b-[22px] bg-black pl-4 pr-2 text-white shadow-[0_0_44px_rgba(255,255,255,0.1)]"
        aria-label="Main"
      >
        <Flare side="l" />
        <Flare side="r" />
        <a href="#top" className="flex items-center gap-2 pr-2 text-[13.5px] font-semibold tracking-wide">
          <Logo size={18} />
          HOVR
        </a>
        <span className="mx-1 hidden h-4 w-px bg-white/10 md:block" />
        <div className="hidden items-center md:flex">
          {links.map(([label, href]) => (
            <a
              key={href}
              href={href}
              aria-current={active === href.slice(1) ? 'location' : undefined}
              className={`relative before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] rounded-full px-3 py-1.5 text-[13px] transition-colors hover:bg-white/10 hover:text-white ${active === href.slice(1) ? 'bg-white/10 text-white' : 'text-white/60'}`}
            >
              {label}
            </a>
          ))}
        </div>
        <a
          href="https://github.com/EthanRodrigues001/hovr"
          aria-label="GitHub"
          className="relative before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] ml-1 hidden size-8 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white sm:flex"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>
        </a>
        <button
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="nav-menu"
          onClick={() => setOpen((o) => !o)}
          className="ml-1 inline-flex size-10 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white md:hidden"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
        <a
          href={downloadUrl}
          className="relative before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] ml-1 inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold text-black transition-transform hover:scale-[1.03] active:scale-95"
        >
          <WindowsIcon size={14} />
          Download
        </a>
        {open && (
          <div id="nav-menu" className="absolute left-1/2 top-[calc(100%+8px)] w-[min(260px,calc(100vw-40px))] -translate-x-1/2 rounded-[22px] bg-black p-2 md:hidden">
            {[...links, ['GitHub', 'https://github.com/EthanRodrigues001/hovr'] as const].map(([label, href]) => (
              <a key={href} href={href} onClick={() => setOpen(false)} aria-current={active === href.slice(1) ? 'location' : undefined} className="flex h-11 items-center rounded-full px-4 text-[15px] text-white/80 transition-colors hover:bg-white/10 hover:text-white">
                {label}
              </a>
            ))}
          </div>
        )}
      </nav>
    </header>
  )
}

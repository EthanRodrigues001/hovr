'use client'

import { useEffect, useState } from 'react'
import { UsageLayer } from '@/hovr/src/components/Notch'
import { DictationPill, type PillWord } from '@/hovr/src/components/DictationPill'
import { ProviderLogo } from '@/hovr/src/components/ProviderLogo'
import { bus } from '@/hovr/src/dictation/ui/levelBus'
import { useStore } from '@/hovr/src/store/appStore'
import type { ProviderId, UsageWindow } from '@/hovr/shared/usage'
import { ContourBg } from './ContourBg'
import { HeroMark } from './HeroMark'
import { demoChips, RealNotch } from './RealNotch'
import { WindowsIcon } from './WindowsIcon'

const H = 3_600_000
const STACK: ProviderId[] = ['claude', 'codex', 'cursor', 'antigravity', 'grok', 'opencode']
const HAND = { fontFamily: 'var(--font-hand)' } as const
const WORDS: PillWord[] = 'ship the dictation update on Friday and'.split(' ').map((text, i, a) => ({ text, final: i < a.length - 2 }))
const LIMITS: Array<[ProviderId, string, string, UsageWindow['kind'], number, number, number]> = [
  // provider, tool, window, kind, used %, resets in (h), window length (min)
  ['claude', 'Claude Code', 'Session', 'session', 73, 3, 300],
  ['codex', 'Codex', 'Monthly', 'monthly', 31, 450, 44640],
  ['antigravity', 'Antigravity', 'Weekly', 'weekly', 12, 110, 10080]
]

const card = 'overflow-hidden rounded-[26px] border border-white/12 bg-black/90'

function Flare({ side }: { side: 'l' | 'r' }) {
  return (
    <svg aria-hidden width="8" height="8" viewBox="0 0 8 8" className="absolute top-0 block" style={side === 'l' ? { right: '100%' } : { left: '100%' }}>
      <path d={side === 'l' ? 'M0 0H8V8A8 8 0 0 0 0 0Z' : 'M8 0H0V8A8 8 0 0 1 8 0Z'} fill="#000" />
    </svg>
  )
}

/** One window each, so the opened card matches the closed notch and fits above the models. */
function sample(now: number) {
  const usage = Object.fromEntries(
    LIMITS.map(([id, , label, kind, used, reset, mins]) => [
      id,
      { checkedAt: new Date(now).toISOString(), windows: [{ id: label, kind, label, usedPercent: used, resetsAt: new Date(now + reset * H).toISOString(), windowDurationMins: mins }] }
    ])
  )
  const providers = LIMITS.map(([id, label]) => ({ id, label, installed: true, enabled: true, supportsLimits: true, authState: 'authenticated' as const, checkedAt: new Date(now).toISOString() }))
  return { usage, providers }
}

/** The app's own opened notch (header and usage cards), at the app's width and shrunk whole. */
function OpenNotch() {
  const [contentH, setContentH] = useState(0)
  return (
    <div className="absolute right-[40px] top-0" style={{ zoom: 0.78 }}>
      <div className="notch is-open" style={{ position: 'relative', top: 0, left: 0, transform: 'none', width: 640, height: contentH + 46, borderRadius: '0 0 26px 26px', boxShadow: '0 30px 70px -20px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,255,255,0.12)' }}>
        <Flare side="l" />
        <Flare side="r" />
        <div className="clip">
          <div className="layer-wrap">
            <UsageLayer onContentHeight={setContentH} />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Hex's mark, from hex/site/src/App.tsx (MIT). */
const HexMark = ({ size }: { size: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M32 4 57 18.5v27L32 60 7 45.5v-27Z" />
    <path d="M32 15 48 24.25v15.5L32 49l-16-9.25v-15.5Z" />
    <path fill="currentColor" stroke="none" d="m32 24 7.5 4.25v8.5L32 41l-7.5-4.25v-8.5Z" />
  </svg>
)

/** Hex and Handy with their own marks (handy.png is Handy's app icon, MIT). */
function Rivals({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`flex items-center justify-center gap-3 whitespace-nowrap ${className}`} style={{ fontSize: size }}>
      <span className="text-white/55">an alternative to</span>
      <span className="flex items-center gap-2 font-semibold">
        <HexMark size={size * 1.35} />
        Hex
      </span>
      <span className="-ml-3 text-white/55">,</span>
      <span className="flex items-center gap-2 font-semibold">
        <img src="/og/handy.png" alt="" width={size * 1.6} height={size * 1.6} />
        Handy
      </span>
      <span className="text-white/55">+ more</span>
    </span>
  )
}

const Key = ({ children, wide }: { children: string; wide?: boolean }) => (
  <span className={`flex h-[50px] items-center justify-center rounded-[12px] bg-[linear-gradient(#fff,#d4d4da)] text-[18px] font-semibold text-black shadow-[0_5px_0_#5b5b63,0_14px_24px_-8px_#000] ${wide ? 'w-[108px]' : 'w-[68px]'}`}>
    {children}
  </span>
)

const Keys = () => (
  <span className="flex items-center gap-2.5">
    <Key>Ctrl</Key>
    <Key wide>Space</Key>
  </span>
)

const Note = ({ children, className }: { children: string; className: string }) => (
  <span className={`absolute whitespace-nowrap text-[28px] leading-none text-white [text-shadow:0_0_10px_#050505,0_0_10px_#050505] ${className}`} style={HAND}>
    {children}
  </span>
)

/** The app's real word pill, as it looks while you talk. */
function Pill() {
  const look = useStore((s) => s.settings.dictation)
  return (
    <div className="hovr-stage rounded-full ring-1 ring-white/20" style={{ zoom: 1.15 }}>
      <DictationPill words={WORDS} layout="escHint" background="contours" look={{ ...look, accent: 'mint' }} reduceMotion={false} />
    </div>
  )
}


// centre x, centre y, size, tilt, blur, opacity: far tiles are small, soft and faint
const SCATTER: Array<[ProviderId, number, number, number, number, number, number]> = [
  ['claude', 300, 66, 74, -12, 0, 1],
  ['codex', 392, 268, 50, 14, 1.2, 0.95],
  ['cursor', 1126, 272, 70, 11, 0, 1],
  ['antigravity', 366, 494, 96, -10, 0, 1],
  ['codex', 276, 562, 60, 14, 1.2, 0.95],
  ['cursor', 160, 476, 50, -15, 2, 0.85],
  ['grok', 776, 266, 46, -16, 1.5, 0.95],
  ['opencode', 1134, 488, 56, -13, 1.5, 0.8]
]

const Tiles = () => (
  <>
    {SCATTER.map(([id, x, y, size, rot, blur, opacity], i) => (
      <span
        key={i}
        className="absolute grid place-items-center bg-[#111114] shadow-[0_24px_36px_-14px_#000,inset_0_0_0_1px_rgba(255,255,255,0.2)] [&_svg]:size-[52%]"
        style={{ left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size * 0.27, opacity, transform: `rotate(${rot}deg)`, filter: blur ? `blur(${blur}px)` : undefined }}
      >
        <ProviderLogo id={id} size={24} />
      </span>
    ))}
  </>
)

/** 1200x630 social card: the headline, the notch closed and hovered open, and the speech models. Rendered to app/opengraph-image.png. */
export function OgSite() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    void useStore
      .getState()
      .hydrate()
      .then(() => {
        useStore.setState((st) => ({ ...sample(Date.now()), settings: { ...st.settings, pinned: LIMITS.map(([id]) => id) } }))
        setReady(true)
      })
    const id = window.setInterval(() => {
      const t = performance.now() / 1000
      bus.target = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.3) * 0.5 + 0.55)
    }, 80)
    return () => window.clearInterval(id)
  }, [])
  if (!ready) return null
  return (
    <div className="hovr-stage relative overflow-hidden bg-[#050505] text-white" style={{ width: 1200, height: 630, fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      <ContourBg className="opacity-[0.22]" lines={14} scale={1.15} fade="none" />
      <div aria-hidden className="absolute bottom-0 left-0 h-[320px] w-[520px] bg-[radial-gradient(ellipse_at_bottom_left,#050505_20%,rgba(5,5,5,0.75)_45%,transparent_70%)]" />
      <div aria-hidden className="absolute bottom-0 right-0 h-[320px] w-[520px] bg-[radial-gradient(ellipse_at_bottom_right,#050505_20%,rgba(5,5,5,0.75)_45%,transparent_70%)]" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[120px] bg-[linear-gradient(to_top,rgba(5,5,5,0.55),transparent)]" />
      <div aria-hidden className="absolute inset-y-0 left-0 w-[140px] bg-[linear-gradient(to_right,rgba(5,5,5,0.55),transparent)]" />
      <div className="absolute left-[26px] top-[22px] flex items-center gap-3 text-[24px] font-semibold tracking-wide">
        <HeroMark size={34} />
        HOVR
      </div>
      <h1 className="absolute left-[44px] top-[140px] w-[360px] text-[60px] font-semibold leading-[1.12] tracking-[-0.04em]">
        A Dynamic
        <br />
        Island <span className="text-white/55">for</span>
        <br />
        <span className="text-white/55">
          AI limits
          <br />
          and voice.
        </span>
      </h1>
      <Tiles />
      <span className="absolute bottom-[26px] left-[28px] flex items-center gap-2.5 text-[19px] font-medium text-white/65">
        <WindowsIcon size={18} />
        For Windows
      </span>

      <div aria-hidden className="absolute left-[360px] top-[-45px] h-[90px] w-[840px] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.13),transparent)]" />
      <RealNotch chips={demoChips([['claude', 27], ['codex', 69], ['antigravity', 88]])} zoom={1.35} style="mini" className="absolute left-[392px] top-0 [filter:drop-shadow(0_0_1px_rgba(255,255,255,0.45))]" />
      <svg aria-hidden className="absolute left-0 top-0" width="1200" height="630" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M500 56 C 490 120, 560 150, 652 128" />
        <path d="M634 118 L 655 127 L 640 145" />
      </svg>
      <p className="absolute left-[404px] top-[158px] w-[264px] text-center text-[34px] leading-[1.02] text-white [text-shadow:0_0_10px_#050505,0_0_10px_#050505]" style={HAND}>
        hover to see limits
        <br />
        &amp; usage analytics
      </p>
      <OpenNotch />

      <div className="absolute left-[462px] top-[322px]">
        <Keys />
      </div>
      <Note className="left-[768px] top-[386px]">your words, typed into any app</Note>
      <svg aria-hidden className="absolute left-0 top-0" width="1200" height="630" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M662 340 C 676 322, 698 322, 714 342" />
        <path d="M702 339 L 715 344 L 717 330" />
      </svg>
      <div className="absolute left-[732px] top-[327px]">
        <Pill />
      </div>
      <div className="absolute left-[412px] top-[456px] w-[776px]">
        <p className="text-center text-[19px] text-white/70">
          <span className="font-semibold text-white">Parakeet, Whisper &amp; Moonshine</span> voice models, run locally
        </p>
      </div>
      <div className="absolute left-[412px] top-[526px] flex w-[776px] flex-col items-center gap-2">
        <Rivals size={23} />
        <p className="text-[15px] text-white/65">Free · Open source · Offline · Your voice never leaves your PC</p>
      </div>
    </div>
  )
}

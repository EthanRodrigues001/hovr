'use client'

import { useEffect, useState } from 'react'
import { DictationPill, type PillStatus, type PillWord } from '@/hovr/src/components/DictationPill'
import { Logo } from '@/hovr/src/components/Logo'
import { useStore } from '@/hovr/src/store/appStore'
import type { Accent, Background } from '@/hovr/shared/dictation/settings'
import type { CollapsedStyle } from '@/hovr/shared/types'
import type { ProviderId } from '@/hovr/shared/usage'
import { DitherWallpaper } from './DitherWallpaper'
import { demoChips, RealNotch } from './RealNotch'

const PINNED: ProviderId[] = ['claude', 'codex', 'antigravity']
const words = (text: string): PillWord[] => text.split(' ').map((t, i, all) => ({ text: t, final: i < all.length - 2 }))

type Tile = { label: string; style: CollapsedStyle; island?: boolean; said?: string; status?: PillStatus; accent: Accent; background: Background }
const TILES: Tile[] = [
  { label: 'Percentages', style: 'chips', said: 'ship the update on Friday', accent: 'mint', background: 'contours' },
  { label: 'Compact', style: 'compact', status: { icon: 'spinner', title: 'Transcribing' }, accent: 'violet', background: 'none' },
  { label: 'Edge glow', style: 'edge', status: { icon: 'check', title: 'Typed', detail: '14 words' }, accent: 'mint', background: 'none' },
  { label: 'Mini, as a Dynamic Island', style: 'mini', island: true, status: { title: 'Listening', detail: 'say something' }, accent: 'amber', background: 'none' }
]

/** 960x640: four closed-notch styles, each with the word pill in one of its states. Screenshot source, see scripts/crops.cjs. */
export function PillShot() {
  const [ready, setReady] = useState(false)
  const look = useStore((s) => s.settings.dictation)
  useEffect(() => {
    void useStore
      .getState()
      .hydrate()
      .then(() => {
        // Mini and Edge glow show one tool unless more are pinned
        useStore.setState((st) => ({ settings: { ...st.settings, pinned: PINNED } }))
        setReady(true)
      })
  }, [])
  if (!ready) return null
  const chips = demoChips([['claude', 27], ['codex', 69], ['antigravity', 88]])
  return (
    <div className="hovr-stage grid grid-cols-2 grid-rows-2 gap-4 bg-[#050505] p-4 text-white" style={{ width: 960, height: 640, fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      {TILES.map((t) => (
        <div key={t.label} className="relative overflow-hidden rounded-[26px] bg-black ring-1 ring-inset ring-white/15">
          <DitherWallpaper className="opacity-60" />
          <RealNotch chips={chips} style={t.style} island={t.island} zoom={1.7} className={`absolute left-1/2 -translate-x-1/2 ${t.island ? 'top-4' : 'top-0'}`} />
          <div className="absolute inset-x-0 top-[138px] flex justify-center">
            <div className="rounded-full ring-1 ring-white/15" style={{ zoom: 1.2 }}>
              <DictationPill words={t.said ? words(t.said) : []} status={t.status} layout="text" background={t.background} look={{ ...look, accent: t.accent }} reduceMotion={false} />
            </div>
          </div>
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/85 px-4 py-1.5 text-[18px] font-semibold">{t.label}</span>
        </div>
      ))}
    </div>
  )
}

function Toast({ title, body, app = true }: { title: string; body: string; app?: boolean }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-[#202023] p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,1)]">
      {app && (
        <div className="flex items-center gap-3 text-[20px] text-white/55">
          <Logo size={22} />
          HOVR
          <span className="ml-auto text-white/35">now</span>
        </div>
      )}
      <p className="mt-3 text-[26px] font-semibold text-white">{title}</p>
      <p className="mt-1 text-[21px] leading-snug text-white/60">{body}</p>
    </div>
  )
}

/** 960x640 render of two HOVR notifications. */
export function AlertShot() {
  return (
    <div className="relative flex flex-col justify-center gap-5 overflow-hidden bg-[#0d0d0f] px-14" style={{ width: 960, height: 640, fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_50%_0%,rgba(255,255,255,0.07),transparent_70%)]" />
      <div className="relative space-y-5">
        <Toast title="Claude Code session: 27% left" body="At this pace it runs out in 44 minutes, before it resets in 2h 59m." />
        <Toast app={false} title="Codex monthly will run out early" body="At the current pace it runs out Wed Nov 11, 8 days before it resets." />
      </div>
    </div>
  )
}

'use client'

import { CollapsedPill, type Chip } from '@/hovr/src/components/Notch'
import { PROVIDER_META } from '@/hovr/src/lib/providers'
import type { CollapsedStyle } from '@/hovr/shared/types'
import type { ProviderId } from '@/hovr/shared/usage'

/** Fixed readings for pictures that must not depend on the store. */
export const demoChips = (pairs: Array<[ProviderId, number]>): Chip[] =>
  pairs.map(([id, remaining]) => ({ status: { id, label: PROVIDER_META[id].short } as Chip['status'], remaining }))

function Flare({ side }: { side: 'l' | 'r' }) {
  return (
    <svg aria-hidden width="8" height="8" viewBox="0 0 8 8" className="absolute top-0 block" style={side === 'l' ? { right: '100%' } : { left: '100%' }}>
      <path d={side === 'l' ? 'M0 0H8V8A8 8 0 0 0 0 0Z' : 'M8 0H0V8A8 8 0 0 1 8 0Z'} fill="#000" />
    </svg>
  )
}

/** The app's closed notch at its real size (28px tall); `zoom` enlarges it whole, so proportions never drift. */
export function RealNotch({ chips, zoom = 1, island = false, style = 'chips', className = '' }: { chips: Chip[]; zoom?: number; island?: boolean; style?: CollapsedStyle; className?: string }) {
  return (
    <div className={className}>
      <div className={`hovr-stage relative flex h-[28px] w-max items-center bg-black text-white ${island ? 'rounded-[14px] pr-1' : 'rounded-b-[14px]'}`} style={{ zoom, fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
        {!island && <Flare side="l" />}
        {!island && <Flare side="r" />}
        <CollapsedPill chips={chips} style={style} />
      </div>
    </div>
  )
}

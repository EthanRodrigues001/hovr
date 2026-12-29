import { tightestFirst } from './usageMath'

/** Remaining at or below this is the "critical" tone (same cut as remainingTone in src/lib/providers.ts). */
const CRITICAL_AT = 10

/**
 * Mini and Edge glow start with one tool, the tightest. Pinned tools replace it.
 * The other styles show every tool.
 */
export function pinnedChips<T extends { remaining: number | null; status: { id: string } }>(chips: T[], style: string, pinned: readonly string[]): T[] {
  if (style !== 'mini' && style !== 'edge') return chips
  const chosen = chips.filter((c) => pinned.includes(c.status.id))
  return chosen.length ? chosen : tightestFirst(chips).slice(0, 1)
}

/** The closed pill's tools: tightest first (stable on ties), `max` shown, the rest counted. */
export function pillChips<T extends { remaining: number | null }>(chips: T[], max: number): { shown: T[]; extra: number; hiddenCritical: boolean } {
  const sorted = tightestFirst(chips)
  const shown = sorted.slice(0, max)
  const hidden = sorted.slice(max)
  return { shown, extra: hidden.length, hiddenCritical: hidden.some((c) => c.remaining !== null && c.remaining <= CRITICAL_AT) }
}

/** Pure percent maths for a usage row, so a NaN, Infinity or out-of-range reading never reaches the DOM. */
import type { UsageWindow } from '../../shared/usage'
import { clampPercent, remainingPercent } from '../../shared/usageMath'

export interface RowPercents {
  /** Whole percent left (0..99 once used, 100 untouched); drives the tone. */
  remaining: number
  /** Unrounded percent left, 0..100, for the bar width. */
  exact: number
  /** Text for the big figure: one decimal only just under 100%. */
  shown: string
  /** Whole percent used, 0..100. */
  used: number
}

export function rowPercents(usedPercent: number): RowPercents {
  const exact = 100 - clampPercent(usedPercent)
  const remaining = remainingPercent({ usedPercent } as UsageWindow)
  const shown = exact > 95 && exact < 100 ? exact.toFixed(1).replace(/\.0$/, '') : String(remaining)
  return { remaining, exact, shown, used: Math.round(100 - exact) }
}

import { describe, expect, it } from 'vitest'
import { codexPlanLabel, parseCodexRateLimits } from '../electron/main/providers/codexParse'

const AT = '2026-10-30T12:00:00.000Z'
const limits = (rateLimits: object | null) => ({ rateLimits })

describe('parseCodexRateLimits', () => {
  it('free plan: single monthly window, account from account/read', () => {
    const out = parseCodexRateLimits(
      limits({ planType: 'free', primary: { usedPercent: 23, windowDurationMins: 43200, resetsAt: 1800733886 }, secondary: null }),
      { account: { type: 'chatgpt', email: 'a@b.c' } },
      AT
    )
    expect(out.account).toBe('a@b.c')
    expect(out.plan).toBe('Free')
    expect(out.windows).toEqual([
      {
        id: 'primary',
        kind: 'monthly',
        label: 'Monthly',
        usedPercent: 23,
        windowDurationMins: 43200,
        resetsAt: new Date(1800733886 * 1000).toISOString()
      }
    ])
  })

  it('paid plan: 5h session + weekly', () => {
    const out = parseCodexRateLimits(
      limits({ planType: 'plus', primary: { usedPercent: 10, windowDurationMins: 300 }, secondary: { usedPercent: 60, windowDurationMins: 10080 } }),
      undefined,
      AT
    )
    expect(out.windows.map((w) => [w.id, w.kind, w.usedPercent])).toEqual([
      ['primary', 'session', 10],
      ['secondary', 'weekly', 60]
    ])
  })

  it('falls back to plan-based durations, clamps and skips junk windows', () => {
    const paid = parseCodexRateLimits(limits({ planType: 'pro', primary: { usedPercent: 140 }, secondary: { usedPercent: 'x' } }), undefined, AT)
    expect(paid.windows.map((w) => [w.kind, w.usedPercent])).toEqual([['session', 100]])
    const go = parseCodexRateLimits(limits({ planType: 'go', primary: { usedPercent: 1 } }), undefined, AT)
    expect(go.windows[0].kind).toBe('monthly')
  })

  it('no windows => unsupported (keeps the plan); junk => probeFailed', () => {
    const none = parseCodexRateLimits(limits({ planType: 'enterprise', primary: null }), undefined, AT)
    expect(none.unavailable?.reason).toBe('unsupported')
    expect(none.plan).toBe('Enterprise')
    expect(parseCodexRateLimits(limits(null), undefined, AT).unavailable?.reason).toBe('probeFailed')
    expect(parseCodexRateLimits('x', 'y', AT).unavailable?.reason).toBe('probeFailed')
  })

  it('plan label', () => {
    expect(codexPlanLabel('team')).toBe('Team')
    expect(codexPlanLabel('')).toBeUndefined()
    expect(codexPlanLabel(3)).toBeUndefined()
  })
})

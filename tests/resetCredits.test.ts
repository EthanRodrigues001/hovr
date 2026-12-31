import { describe, expect, it } from 'vitest'
import { parseCodexRateLimits } from '../electron/main/providers/codexParse'

describe('saved limit resets', () => {
  it('reads the Codex count', () => {
    const result = { rateLimits: { primary: { usedPercent: 1 } }, rateLimitResetCredits: { availableCount: 1 } }
    expect(parseCodexRateLimits(result, null, '2026-12-05T00:00:00Z').resets).toBe(1)
  })
})

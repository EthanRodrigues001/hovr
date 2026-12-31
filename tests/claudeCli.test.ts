import { describe, expect, it } from 'vitest'
import { parseClaudeUsageText, parseResetText } from '../electron/main/providers/claudeCli'

const AT = '2026-11-26T00:00:00.000Z'

// Real output of `claude -p "/usage"` (trimmed), 2026-11-26.
const SAMPLE = `You are currently using your subscription to power your Claude Code usage

Current session: 17% used · resets Nov 26, 3am (Asia/Kolkata)
Current week (all models): 3% used · resets Dec 2, 3:30pm (Asia/Kolkata)

What's contributing to your usage?
Approximate · sessions on this machine only · shares overlap

Last 24h · 122 requests · 8 sessions
  51%  Start fresh when you switch tasks · run /clear
`

describe('parseResetText', () => {
  it('reads date, time and zone', () => {
    expect(parseResetText('Nov 26, 3am (Asia/Kolkata)', new Date(AT), 'UTC')).toBe('2026-11-25T21:30:00.000Z')
    expect(parseResetText('Dec 2, 3:30pm (Asia/Kolkata)', new Date(AT), 'UTC')).toBe('2026-12-02T10:00:00.000Z')
  })
  it('time only means the next such moment', () => {
    expect(parseResetText('3am (UTC)', new Date('2026-11-26T02:00:00Z'), 'UTC')).toBe('2026-11-26T03:00:00.000Z')
    expect(parseResetText('3am (UTC)', new Date('2026-11-26T04:00:00Z'), 'UTC')).toBe('2026-11-27T03:00:00.000Z')
  })
  it('rolls into next year for a January date read in December', () => {
    expect(parseResetText('Jan 2, 9am (UTC)', new Date('2026-12-30T00:00:00Z'), 'UTC')).toBe('2027-01-02T09:00:00.000Z')
  })
  it('reads a date with a year', () => {
    expect(parseResetText('Jan 5, 2027, 9am (UTC)', new Date('2026-12-30T00:00:00Z'), 'UTC')).toBe('2027-01-05T09:00:00.000Z')
  })
  it('gives up on junk and unknown zones', () => {
    expect(parseResetText('soon', new Date(AT), 'UTC')).toBeUndefined()
    expect(parseResetText('Nov 26, 3am (Not/AZone)', new Date(AT), 'UTC')).toBeUndefined()
  })
})

describe('parseClaudeUsageText', () => {
  it('maps session and weekly, ignores the advice sections', () => {
    const out = parseClaudeUsageText(SAMPLE, AT)
    expect(out.unavailable).toBeUndefined()
    expect(out.windows.map((w) => [w.id, w.kind, w.usedPercent])).toEqual([
      ['five_hour', 'session', 17],
      ['seven_day', 'weekly', 3]
    ])
    expect(out.windows[0].resetsAt).toBe('2026-11-25T21:30:00.000Z')
  })
  it('reads a per-model weekly line', () => {
    const out = parseClaudeUsageText(
      'Current session: 1% used\nCurrent week (Sonnet only): 40% used · resets Dec 2, 3:30pm (Asia/Kolkata)',
      AT
    )
    expect(out.windows[1]).toMatchObject({ id: 'seven_day_sonnet', label: 'Weekly · Sonnet', usedPercent: 40 })
  })
  it('keeps a window whose reset text it cannot read', () => {
    const out = parseClaudeUsageText('Current session: 5% used · resets whenever', AT)
    expect(out.windows[0].usedPercent).toBe(5)
    expect(out.windows[0].resetsAt).toBeUndefined()
  })
  it('rejects half-read output', () => {
    expect(parseClaudeUsageText('Current session: 17% used\nCurrent week (all models): 3', AT).unavailable).toBeTruthy()
    expect(parseClaudeUsageText('Current week (all models): 3% used', AT).unavailable).toBeTruthy()
  })
  it('reports unavailable for output without limits', () => {
    expect(parseClaudeUsageText('Not logged in · Please run /login', AT).unavailable).toBeTruthy()
    expect(parseClaudeUsageText('', AT).unavailable).toBeTruthy()
  })
})

describe('newer /usage lines', () => {
  it('reads the reset after the elapsed-time segment', () => {
    const out = parseClaudeUsageText(
      'Current session: 16% used · 2h 43m of 5h · resets Nov 26, 3am (Asia/Kolkata)\n' +
        'Current week (all models): 19% used · day 3 of 7 · resets Dec 2, 3:30pm (Asia/Kolkata)',
      AT
    )
    expect(out.windows.map((w) => [w.id, w.usedPercent])).toEqual([
      ['five_hour', 16],
      ['seven_day', 19]
    ])
    expect(out.windows[0].resetsAt).toBe('2026-11-25T21:30:00.000Z')
    expect(out.windows[1].resetsAt).toBeDefined()
  })

  it('keeps the percentage when there is no reset at all', () => {
    const out = parseClaudeUsageText('Current session: 0% used · 0h of 5h', AT)
    expect(out.windows[0]).toMatchObject({ usedPercent: 0 })
    expect(out.windows[0].resetsAt).toBeUndefined()
  })
})

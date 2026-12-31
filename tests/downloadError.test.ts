import { describe, expect, it } from 'vitest'
import { describeDownloadError, truncateAtWord } from '../src/dictation/errorText'

describe('describeDownloadError', () => {
  const cases: Array<[string, RegExp]> = [
    ['getaddrinfo ENOTFOUND huggingface.co while resolving https://huggingface.co/x?download=true', /internet connection/],
    ['fetch failed', /internet connection/],
    ['ENOSPC: no space left on device, write', /disk space/],
    ['HTTP 404 Not Found', /refused|firewall/],
    ['HTTP 403', /refused|firewall/],
    ['HTTP 503 Service Unavailable', /server had a problem/],
    ['SHA-256 mismatch for model.bin', /damaged/]
  ]
  for (const [raw, want] of cases) it(`maps "${raw.slice(0, 30)}"`, () => expect(describeDownloadError(raw)).toMatch(want))
  it('never leaks a URL and has a fallback', () => {
    expect(describeDownloadError('weird https://x.y/z')).toBe('The download failed. Try again.')
    expect(describeDownloadError(undefined)).toBe('The download failed. Try again.')
  })
})

describe('truncateAtWord', () => {
  it('keeps short text', () => expect(truncateAtWord('Mic is busy', 40)).toBe('Mic is busy'))
  it('cuts at a word boundary with an ellipsis', () => {
    const out = truncateAtWord('The speech engine stopped unexpectedly while loading the model', 30)
    expect(out).toBe('The speech engine stopped…')
    expect(out.length).toBeLessThanOrEqual(30)
  })
  it('hard-cuts one long word', () => expect(truncateAtWord('x'.repeat(100), 20)).toHaveLength(20))
})

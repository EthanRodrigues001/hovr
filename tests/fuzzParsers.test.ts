import { describe, expect, it } from 'vitest'
import { parseClaudeUsageText } from '../electron/main/providers/claudeCli'
import { parseCodexRateLimits } from '../electron/main/providers/codexParse'
import { parseCursorUsage } from '../electron/main/providers/cursorParse'
import { parseGrokUsage } from '../electron/main/providers/grokParse'
import { parseOpenCodeGoUsage } from '../electron/main/providers/opencodeParse'
import { parseAgyUsage } from '../electron/main/providers/antigravityParse'
import { parseClaudeLine, parseCodexLine, initialCodexState } from '../electron/main/history/parse'
import { parseCursorEvents } from '../electron/main/history/cursorEvents'
import { readFields, recordsFromRows } from '../electron/main/history/antigravityParse'
import { processTranscript, applyVocabulary, parseVocabularyEntry, removeFillers } from '../shared/dictation/postprocess'

let seed = 99
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const keys = ['five_hour', 'seven_day', 'utilization', 'resets_at', 'rate_limit', 'primary_window', 'used_percent', 'plan_type', 'windows', 'usage', 'limit', 'remaining', 'reset', 'models', 'quotaInfo', 'remainingFraction', 'resetTime', 'data', 'items', 'percent', 'total', 'used']
const junk = (d = 0): unknown => {
  const pool: unknown[] = [null, undefined, NaN, Infinity, -1, 0, 1, 50, 1e308, '', 'x', '2026-01-01T00:00:00Z', true, [], {}]
  const r = rnd()
  if (d < 4 && r < 0.2) return Array.from({ length: Math.floor(rnd() * 4) }, () => junk(d + 1))
  if (d < 4 && r < 0.5) return Object.fromEntries(Array.from({ length: Math.floor(rnd() * 5) }, () => [keys[Math.floor(rnd() * keys.length)], junk(d + 1)]))
  return pool[Math.floor(rnd() * pool.length)]
}
const N = 3000
const checkLimits = (l: { windows?: { usedPercent: number }[] }): void => {
  for (const w of l?.windows ?? []) expect(Number.isFinite(w.usedPercent)).toBe(true)
}

describe('fuzz: usage response parsers never throw and never emit non-finite percents', () => {
  const parsers = {
    claude: (v: unknown, at: string) => parseClaudeUsageText(String(JSON.stringify(v)), at),
    codex: (v: unknown, at: string) => parseCodexRateLimits(v, v, at),
    cursor: parseCursorUsage, grok: parseGrokUsage, opencode: parseOpenCodeGoUsage }
  for (const [name, fn] of Object.entries(parsers)) {
    it(name, () => {
      for (let i = 0; i < N; i++) checkLimits(fn(junk(), '2026-01-01T00:00:00Z') as never)
    })
  }
  it('antigravity', () => {
    for (let i = 0; i < N; i++) {
      for (const w of parseAgyUsage(junk())) expect(Number.isFinite(w.usedPercent)).toBe(true)
    }
  })
})

describe('fuzz: history line parsers', () => {
  it('claude/codex lines: arbitrary strings and json never throw', () => {
    const st = initialCodexState()
    for (let i = 0; i < N; i++) {
      const s = rnd() < 0.5 ? JSON.stringify(junk()) : String.fromCharCode(...Array.from({ length: 30 }, () => Math.floor(rnd() * 300)))
      parseClaudeLine(s)
      parseCodexLine(s, st)
    }
  })
  it('cursor events', () => {
    for (let i = 0; i < N; i++) for (const r of parseCursorEvents(junk())) expect(Number.isFinite(r.input ?? 0)).toBe(true)
  })
  it('antigravity protobuf: readFields only ever throws a plain Error, rows never escape', () => {
    const bytes = (): Uint8Array => Uint8Array.from({ length: Math.floor(rnd() * 64) }, () => Math.floor(rnd() * 256))
    for (let i = 0; i < N; i++) {
      try {
        readFields(bytes())
      } catch (e) {
        expect(e).toBeInstanceOf(Error)
      }
      const rows = Array.from({ length: 3 }, (_, idx) => ({ idx, blob: bytes() }))
      for (const r of recordsFromRows('s', rows, rows, 1)) {
        for (const k of ['input', 'output', 'cacheRead', 'cacheWrite'] as const) expect(Number.isFinite(r[k])).toBe(true)
        expect(r.model).toBeTruthy()
      }
    }
  })
  it('antigravity protobuf: valid-but-weird structures (huge varints, deep nesting)', () => {
    const big = Uint8Array.from([0x08, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01])
    expect(() => recordsFromRows('s', [{ idx: 0, blob: big }], [{ idx: 0, blob: big }], 1)).not.toThrow()
    expect(() => readFields(new Uint8Array(0))).not.toThrow()
    let nested: Uint8Array = Uint8Array.from([0x08, 0x01])
    for (let d = 0; d < 200; d++) nested = Uint8Array.from([0x0a, nested.length, ...nested].slice(0, 300))
    expect(() => recordsFromRows('s', [{ idx: 0, blob: nested }], [], 1)).not.toThrow()
  })
})

describe('fuzz: dictation text', () => {
  const words = ['um', 'uh', 'Claude', 'hovr', '', ' ', '\n', 'the', 'a.', '🙂', '—', '(', '[', '\\', '$&', '.*', '$1']
  const text = (): string => Array.from({ length: Math.floor(rnd() * 12) }, () => words[Math.floor(rnd() * words.length)]).join(' ')
  it('postprocess / vocabulary never throw on regex-special input', () => {
    for (let i = 0; i < N; i++) {
      const vocab = Array.from({ length: Math.floor(rnd() * 4) }, text)
      applyVocabulary(text(), vocab)
      parseVocabularyEntry(text())
      removeFillers(text())
      processTranscript(text(), { vocabulary: vocab, removeFillers: true, languages: ['en'] } as never)
    }
  })
})

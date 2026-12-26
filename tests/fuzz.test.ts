import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { sanitize } from '../shared/settingsSanitize'
import { DEFAULT_SETTINGS } from '../shared/types'
import { readSettingsFile } from '../electron/store/settingsFile'

// Deterministic PRNG so a failure is reproducible.
let seed = 1337
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const junk = (depth = 0): unknown => {
  const pool: unknown[] = [null, undefined, NaN, Infinity, -Infinity, 0, -1, 1e308, '', 'x', true, false, [], {}, '__proto__', Symbol.iterator.toString()]
  const r = rnd()
  if (depth < 3 && r < 0.2) return Array.from({ length: Math.floor(rnd() * 4) }, () => junk(depth + 1))
  if (depth < 3 && r < 0.4) return Object.fromEntries(Array.from({ length: Math.floor(rnd() * 4) }, () => [['x', 'y', 'width', 'height', 'enabled', '__proto__', 'constructor'][Math.floor(rnd() * 7)], junk(depth + 1)]))
  return pool[Math.floor(rnd() * pool.length)]
}
const keys = Object.keys(DEFAULT_SETTINGS)

describe('fuzz: settings sanitize', () => {
  it('always returns a shape-valid Settings and never throws, for 3000 random inputs', () => {
    for (let i = 0; i < 3000; i++) {
      const input = Object.fromEntries(keys.map((k) => [k, junk()]).filter(() => rnd() < 0.6))
      const out = sanitize(DEFAULT_SETTINGS, input as never)
      expect(Number.isFinite(out.usageRefreshMinutes)).toBe(true)
      expect(out.usageRefreshMinutes).toBeGreaterThanOrEqual(1)
      expect(out.usageRefreshMinutes).toBeLessThanOrEqual(60)
      expect(Array.isArray(out.disabledProviders)).toBe(true)
      expect(['chips', 'compact', 'edge', 'mini']).toContain(out.collapsedStyle)
      expect(typeof out.launchAtLogin).toBe('boolean')
      expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    }
  })
  it('does not pollute Object.prototype via __proto__ keys', () => {
    sanitize(DEFAULT_SETTINGS, JSON.parse('{"__proto__":{"polluted":1},"dictation":{"__proto__":{"polluted":1}}}'))
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe('fuzz: settings file reader', () => {
  it('survives truncated, binary and empty files without throwing', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const dir = mkdtempSync(join(tmpdir(), 'hovr-fuzz-'))
    try {
      const good = JSON.stringify({ notifications: false, usageRefreshMinutes: 5 })
      const cases: (string | Buffer)[] = ['', ' ', 'null', '[]', '"s"', '123', '{', good.slice(0, 10), Buffer.from([0xff, 0xfe, 0, 1, 2]), '\ufeff' + good, '{"a":1}'.repeat(2000)]
      cases.forEach((c, i) => {
        const p = join(dir, `s${i}.json`)
        writeFileSync(p, c)
        const r = readSettingsFile(p)
        expect(r.settings).toBeTruthy()
        expect(Number.isFinite(r.settings.usageRefreshMinutes)).toBe(true)
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
      vi.restoreAllMocks()
    }
  })
})

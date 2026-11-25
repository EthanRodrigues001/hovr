import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DICTATION,
  MAX_VOCABULARY,
  isValidShortcut,
  sanitizeDictation,
  sanitizeVocabulary
} from '../shared/dictation/settings'

describe('sanitizeDictation', () => {
  it('returns the base for non-objects', () => {
    for (const bad of [null, undefined, 5, 'x', [1], true]) {
      expect(sanitizeDictation(DEFAULT_DICTATION, bad)).toEqual(DEFAULT_DICTATION)
    }
  })

  it('is off and not set up by default, and an old settings file without setupDone stays that way', () => {
    expect(DEFAULT_DICTATION.enabled).toBe(false)
    expect(DEFAULT_DICTATION.setupDone).toBe(false)
    expect(sanitizeDictation(DEFAULT_DICTATION, { enabled: false, mode: 'hold' }).setupDone).toBe(false)
    expect(sanitizeDictation(DEFAULT_DICTATION, { setupDone: true }).setupDone).toBe(true)
    expect(sanitizeDictation(DEFAULT_DICTATION, { setupDone: 'yes' }).setupDone).toBe(false)
  })

  it('keeps valid fields and resets only the invalid ones', () => {
    const out = sanitizeDictation(DEFAULT_DICTATION, { enabled: true, mode: 'bogus', accent: 'mint', pillLayout: 5 })
    expect(out.enabled).toBe(true)
    expect(out.accent).toBe('mint')
    expect(out.mode).toBe(DEFAULT_DICTATION.mode)
    expect(out.pillLayout).toBe(DEFAULT_DICTATION.pillLayout)
  })

  it('layers over the current values (partial patches)', () => {
    const current = { ...DEFAULT_DICTATION, enabled: true, accent: 'rose' as const }
    const out = sanitizeDictation(current, { notchAnimation: 'arc' })
    expect(out.enabled).toBe(true)
    expect(out.accent).toBe('rose')
    expect(out.notchAnimation).toBe('arc')
  })

  it('clamps numbers and rejects non-finite ones', () => {
    const out = sanitizeDictation(DEFAULT_DICTATION, { holdThresholdMs: 5, tailMs: 99999, idleUnloadMinutes: -3 })
    expect(out.holdThresholdMs).toBe(150)
    expect(out.tailMs).toBe(1000)
    expect(out.idleUnloadMinutes).toBe(0)
    expect(sanitizeDictation(DEFAULT_DICTATION, { holdThresholdMs: NaN }).holdThresholdMs).toBe(DEFAULT_DICTATION.holdThresholdMs)
    expect(sanitizeDictation(DEFAULT_DICTATION, { holdThresholdMs: '400' }).holdThresholdMs).toBe(DEFAULT_DICTATION.holdThresholdMs)
  })

  it('ships safe defaults: off, bolt, hold-or-tap, auto backend', () => {
    expect(DEFAULT_DICTATION).toMatchObject({ enabled: false, notchAnimation: 'bolt', mode: 'hold-or-tap', backend: 'auto', forceCpu: false })
  })

  it('validates shortcuts', () => {
    for (const ok of ['Control+Alt+Space', 'F9', 'Ctrl+Shift+D', 'Alt+Z', 'CommandOrControl+Alt+Space', 'Control+F12']) {
      expect(isValidShortcut(ok), ok).toBe(true)
    }
    for (const bad of ['', 'Control+', '+A', 'Control+Alt', 'Foo+A', 'A+B', 'Control+Alt+Spacebar', 5, null, 'x'.repeat(80)]) {
      expect(isValidShortcut(bad), String(bad)).toBe(false)
    }
    expect(sanitizeDictation(DEFAULT_DICTATION, { shortcut: 'nonsense' }).shortcut).toBe(DEFAULT_DICTATION.shortcut)
    expect(sanitizeDictation(DEFAULT_DICTATION, { shortcut: 'F9' }).shortcut).toBe('F9')
  })
})

describe('sanitizeVocabulary', () => {
  it('trims, collapses spaces, drops blanks and non-strings, de-duplicates case-insensitively', () => {
    expect(sanitizeVocabulary([' hovr ', 'HOVR', 'Claude   Code', '', 3, null, 'claude code'])).toEqual(['hovr', 'Claude Code'])
  })
  it('bounds length and count', () => {
    expect(sanitizeVocabulary(['x'.repeat(161)])).toEqual([])
    const many = Array.from({ length: MAX_VOCABULARY + 50 }, (_, i) => `word${i}`)
    expect(sanitizeVocabulary(many)).toHaveLength(MAX_VOCABULARY)
  })
  it('keeps the old list when the value is not an array', () => {
    const out = sanitizeDictation({ ...DEFAULT_DICTATION, vocabulary: ['keep'] }, { vocabulary: 'nope' })
    expect(out.vocabulary).toEqual(['keep'])
  })
})

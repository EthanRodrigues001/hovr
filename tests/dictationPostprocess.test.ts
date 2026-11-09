import { describe, expect, it } from 'vitest'
import {
  applyVocabulary,
  isEnglishOnly,
  levenshtein,
  normalizeKey,
  processTranscript,
  removeFillers,
  soundex
} from '../shared/dictation/postprocess'

describe('helpers', () => {
  it('normalizeKey, levenshtein, soundex', () => {
    expect(normalizeKey(' Claude Code! ')).toBe('claudecode')
    expect(levenshtein('hover', 'hovr')).toBe(1)
    expect(levenshtein('', 'abc')).toBe(3)
    expect(levenshtein('same', 'same')).toBe(0)
    expect(soundex('Robert')).toBe('R163')
    expect(soundex('Rupert')).toBe('R163')
    expect(soundex('Tymczak')).toBe('T522')
    expect(soundex('123')).toBe('')
  })
})

describe('applyVocabulary', () => {
  it('uses a "sounds like" phrase exactly', () => {
    expect(applyVocabulary('open the cooper nettys cluster', ['Kubernetes | cooper nettys'])).toBe('open the Kubernetes cluster')
  })
  it('fixes the model\'s spelling of a name and keeps surrounding punctuation', () => {
    expect(applyVocabulary('This is a test in Hover.', ['hovr'])).toBe('This is a test in hovr.')
    expect(applyVocabulary('"Hover," she said', ['hovr'])).toBe('"hovr," she said')
  })

  it('joins words the model split: "Charge B" -> "ChargeBee"', () => {
    expect(applyVocabulary('We use Charge B for billing', ['ChargeBee'])).toBe('We use ChargeBee for billing')
  })

  it('matches multi-word entries', () => {
    expect(applyVocabulary('open Cloud Code now', ['Claude Code'])).toBe('open Claude Code now')
  })

  it('uses the user\'s capitalization', () => {
    expect(applyVocabulary('i like kubernetes a lot', ['Kubernetes'])).toBe('i like Kubernetes a lot')
  })

  it('does not rewrite ordinary words that are merely a little similar', () => {
    expect(applyVocabulary('over there', ['hovr'])).toBe('over there')
    expect(applyVocabulary('the cloud is big', ['Claude'])).toBe('the cloud is big')
    expect(applyVocabulary('a bat and a cat', ['Bart'])).toBe('a bat and a cat')
  })

  it('leaves text alone with an empty vocabulary or empty text', () => {
    expect(applyVocabulary('Hover.', [])).toBe('Hover.')
    expect(applyVocabulary('', ['hovr'])).toBe('')
  })

  it('keeps the original spacing and line breaks', () => {
    expect(applyVocabulary('line one\n\nHover  here', ['hovr'])).toBe('line one\n\nhovr  here')
  })
})

describe('removeFillers', () => {
  it('removes um/uh and their commas', () => {
    expect(removeFillers('So, um, I think uh we should go')).toBe('So, I think we should go')
    expect(removeFillers('Uh, hello there')).toBe('Hello there')
    expect(removeFillers('well umm... okay')).toBe('well umm... okay'.replace('umm...', 'umm...')) // ellipsis form is left alone
  })

  it('does not touch real words that merely contain those letters', () => {
    expect(removeFillers('Humble umbrella hummus')).toBe('Humble umbrella hummus')
    expect(removeFillers('the number is under the hum')).toBe('the number is under the hum')
  })

  it('keeps the capital at the start of the sentence', () => {
    expect(removeFillers('Um, the plan works')).toBe('The plan works')
  })
})

describe('isEnglishOnly', () => {
  it('only a single English language counts', () => {
    expect(isEnglishOnly(['en'])).toBe(true)
    expect(isEnglishOnly(['en-US'])).toBe(true)
    expect(isEnglishOnly(['en', 'de'])).toBe(false)
    expect(isEnglishOnly([])).toBe(false)
    expect(isEnglishOnly(['de'])).toBe(false)
  })
})

describe('processTranscript', () => {
  const o = { vocabulary: ['hovr'], removeFillers: true, english: true }
  it('applies fillers then vocabulary', () => {
    expect(processTranscript('Um, open Hover now', o)).toBe('Open hovr now')
  })
  it('skips filler removal for non-English models', () => {
    expect(processTranscript('um open Hover', { ...o, english: false })).toBe('um open hovr')
  })
  it('respects the filler switch', () => {
    expect(processTranscript('um open', { ...o, removeFillers: false })).toBe('um open')
  })
  it('never returns an empty result for a non-empty transcript', () => {
    expect(processTranscript('um', o)).toBe('um')
  })
  it('never throws', () => {
    expect(processTranscript('x', { ...o, vocabulary: [null as unknown as string] })).toBe('x')
  })
})

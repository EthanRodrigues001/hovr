import { describe, expect, it } from 'vitest'
import { StreamTextTracker } from '../shared/dictation/streamText'

describe('StreamTextTracker (grey -> white)', () => {
  it('shows new words grey, then white once they stay the same', () => {
    const t = new StreamTextTracker({ agree: 2, holdBack: 1 })
    expect(t.update('hello')).toEqual({ final: '', tentative: 'hello' })
    expect(t.update('hello this')).toEqual({ final: 'hello', tentative: 'this' })
    expect(t.update('hello this is')).toEqual({ final: 'hello this', tentative: 'is' })
  })

  it('keeps the newest word grey (holdBack) even when stable', () => {
    const t = new StreamTextTracker({ agree: 2, holdBack: 1 })
    t.update('one two')
    expect(t.update('one two')).toEqual({ final: 'one', tentative: 'two' })
  })

  it('a changed word stays grey until it repeats', () => {
    const t = new StreamTextTracker({ agree: 2, holdBack: 0 })
    t.update('a bat')
    const r = t.update('a bad')
    expect(r.final).toBe('a')
    expect(r.tentative).toBe('bad')
    expect(t.update('a bad').final).toBe('a bad')
  })

  it('white text is append-only even if a later hypothesis disagrees', () => {
    const t = new StreamTextTracker({ agree: 2, holdBack: 0 })
    t.update('hello world')
    expect(t.update('hello world').final).toBe('hello world')
    const r = t.update('hullo word again')
    expect(r.final).toBe('hello world')
  })

  it('finish() turns everything white', () => {
    const t = new StreamTextTracker()
    t.update('hello there')
    expect(t.finish('Hello there.')).toEqual({ final: 'Hello there.', tentative: '' })
  })

  it('reset() starts a fresh session', () => {
    const t = new StreamTextTracker({ agree: 1, holdBack: 0 })
    t.update('old text')
    t.reset()
    expect(t.update('new')).toEqual({ final: 'new', tentative: '' })
  })

  it('handles empty and whitespace input', () => {
    const t = new StreamTextTracker()
    expect(t.update('')).toEqual({ final: '', tentative: '' })
    expect(t.update('   ')).toEqual({ final: '', tentative: '' })
  })
})

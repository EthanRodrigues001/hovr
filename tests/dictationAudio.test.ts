import { describe, expect, it } from 'vitest'
import { PrerollBuffer, SAMPLE_RATE, concat, isDigitalSilence, level, rms, splitForBatch } from '../shared/dictation/audio'

const f = (n: number, v: number): Float32Array => new Float32Array(n).fill(v)

describe('audio helpers', () => {
  it('rms and level', () => {
    expect(rms(new Float32Array(0))).toBe(0)
    expect(rms(f(100, 0.5))).toBeCloseTo(0.5)
    expect(level(f(1600, 0))).toBe(0)
    expect(level(f(1600, 0.0005))).toBeLessThan(level(f(1600, 0.05)))
    expect(level(f(1600, 1))).toBe(1)
    expect(level(f(1600, 0.3))).toBeGreaterThan(0.5)
  })

  it('digital silence means exact zeros, not quiet sound', () => {
    expect(isDigitalSilence([f(100, 0), f(100, 0)])).toBe(true)
    expect(isDigitalSilence([f(100, 0), f(100, 0.01)])).toBe(false)
    expect(isDigitalSilence([])).toBe(false)
  })

  it('concat joins in order', () => {
    expect(Array.from(concat([f(2, 1), f(3, 2)]))).toEqual([1, 1, 2, 2, 2])
  })

  it('PrerollBuffer keeps roughly the newest N samples and drains oldest first', () => {
    const p = new PrerollBuffer(3000)
    for (let i = 1; i <= 5; i++) p.push(f(1600, i))
    const out = p.drain()
    expect(out.map((c) => c[0])).toEqual([4, 5]) // 3200 samples >= 3000, older chunks dropped
    expect(p.length).toBe(0)
    expect(p.drain()).toEqual([])
  })

  it('PrerollBuffer never drops the only chunk', () => {
    const p = new PrerollBuffer(100)
    p.push(f(1600, 7))
    expect(p.drain()).toHaveLength(1)
  })

  it('splitForBatch cuts at the limit', () => {
    expect(splitForBatch(f(SAMPLE_RATE * 10, 1))).toHaveLength(1)
    const parts = splitForBatch(f(SAMPLE_RATE * 70, 1), 30)
    expect(parts.map((p) => p.length / SAMPLE_RATE)).toEqual([30, 30, 10])
  })
})

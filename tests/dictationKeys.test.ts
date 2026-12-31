import { describe, expect, it } from 'vitest'
import { ChordTracker, acceleratorToVks } from '../electron/main/dictation/keys'
import { isValidShortcut } from '../shared/dictation/settings'

describe('acceleratorToVks', () => {
  it('maps modifiers, letters, digits, F-keys and named keys', () => {
    expect(acceleratorToVks('Control+Alt+Space')).toEqual([0x11, 0x12, 0x20])
    expect(acceleratorToVks('Ctrl+Shift+d')).toEqual([0x11, 0x10, 0x44])
    expect(acceleratorToVks('F9')).toEqual([0x78])
    expect(acceleratorToVks('Alt+7')).toEqual([0x12, 0x37])
    expect(acceleratorToVks('CommandOrControl+Alt+F12')).toEqual([0x11, 0x12, 0x7b])
  })
  it('returns null for an unknown key', () => {
    expect(acceleratorToVks('Control+Banana')).toBeNull()
    expect(acceleratorToVks('')).toBeNull()
  })
  it('every shortcut the settings accept can be mapped', () => {
    const samples = ['Control+Alt+Space', 'F1', 'F24', 'Ctrl+Plus', 'Alt+Minus', 'Alt+Comma', 'Shift+Backquote', 'Control+PageDown', 'Alt+Escape', 'Super+Z']
    for (const s of samples) {
      expect(isValidShortcut(s), s).toBe(true)
      expect(acceleratorToVks(s), s).not.toBeNull()
    }
  })
})

describe('ChordTracker', () => {
  function make() {
    const down = new Set<number>([0x11, 0x12, 0x20])
    let tick: (() => void) | null = null
    let intervals = 0
    let cleared = 0
    const events: string[] = []
    const t = new ChordTracker({
      vks: [0x11, 0x12, 0x20],
      isDown: (vk) => down.has(vk),
      setInterval: (fn) => {
        intervals++
        tick = fn
        return 1
      },
      clearInterval: () => {
        cleared++
        tick = null
      },
      onPress: () => events.push('press'),
      onRelease: () => events.push('release')
    })
    return { t, down, events, tick: () => tick?.(), stats: () => ({ intervals, cleared }) }
  }

  it('reports press once, polls while held, and reports release when any key comes up', () => {
    const m = make()
    m.t.trigger()
    m.t.trigger() // key auto-repeat of the hotkey
    m.t.trigger()
    expect(m.events).toEqual(['press'])
    expect(m.stats().intervals).toBe(1)
    m.tick()
    expect(m.events).toEqual(['press'])
    m.down.delete(0x12) // Alt released first
    m.tick()
    expect(m.events).toEqual(['press', 'release'])
    expect(m.t.active).toBe(false)
  })

  it('stops polling after release, so nothing runs while idle', () => {
    const m = make()
    m.t.trigger()
    m.down.clear()
    m.tick()
    expect(m.stats().cleared).toBe(1)
    m.tick() // no further polling
    expect(m.events).toEqual(['press', 'release'])
  })

  it('can be triggered again after a release', () => {
    const m = make()
    m.t.trigger()
    m.down.clear()
    m.tick()
    m.down.add(0x11).add(0x12).add(0x20)
    m.t.trigger()
    expect(m.events).toEqual(['press', 'release', 'press'])
  })

  it('stop() ends polling without reporting a release', () => {
    const m = make()
    m.t.trigger()
    m.t.stop()
    expect(m.events).toEqual(['press'])
    expect(m.t.active).toBe(false)
  })
})

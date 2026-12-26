import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  KEYS_UP_WAIT_MS,
  PasteService,
  RESTORE_DELAY_MS,
  chooseChord,
  type PasteOptions,
  type PastePorts,
  type Snapshot
} from '../electron/main/dictation/paste'

interface Snap extends Snapshot {
  content: string
}

/** A fake clipboard with a sequence number that rises on every write, like Windows. */
function setup(initial = 'user clipboard') {
  let content = initial
  let seq = 100
  const keys: string[] = []
  let down = false
  let fg: string | null = 'notepad.exe'
  let failKeys = false
  const timers: Array<{ fn: () => void; at: number; id: number }> = []
  let nextId = 1
  const p: PastePorts<Snap> = {
    snapshot: async () => ({ content, empty: content === '' }),
    setText: async (t) => {
      content = t
      return ++seq
    },
    restore: async (s) => {
      content = s.content
      seq++
    },
    sequence: () => seq,
    sendCtrlV: () => {
      if (failKeys) throw new Error('blocked')
      keys.push('ctrl+v')
    },
    sendCtrlShiftV: () => keys.push('ctrl+shift+v'),
    sendEnter: () => keys.push('enter'),
    foreground: () => fg,
    hotkeyDown: () => down,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    setTimer: (fn, ms) => {
      const id = nextId++
      timers.push({ fn, at: Date.now() + ms, id })
      return setTimeout(fn, ms) as unknown
    },
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now()
  }
  return {
    ports: p,
    svc: new PasteService<Snap>(p),
    keys,
    get clipboard() {
      return content
    },
    userCopies(t: string) {
      content = t
      seq++
    },
    setHotkeyDown(v: boolean) {
      down = v
    },
    setForeground(v: string | null) {
      fg = v
    },
    failKeys(v: boolean) {
      failKeys = v
    }
  }
}

const opts: PasteOptions = { method: 'auto', restoreClipboard: true, autoSubmit: false }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('chooseChord', () => {
  it('auto uses Ctrl+V, except in terminals that need Ctrl+Shift+V', () => {
    expect(chooseChord('auto', 'notepad.exe')).toBe('ctrl-v')
    expect(chooseChord('auto', null)).toBe('ctrl-v')
    expect(chooseChord('auto', 'windowsterminal.exe')).toBe('ctrl-v')
    expect(chooseChord('auto', 'mintty.exe')).toBe('ctrl-shift-v')
    expect(chooseChord('auto', 'alacritty.exe')).toBe('ctrl-shift-v')
  })
  it('an explicit method always wins', () => {
    expect(chooseChord('ctrl-v', 'mintty.exe')).toBe('ctrl-v')
    expect(chooseChord('ctrl-shift-v', 'notepad.exe')).toBe('ctrl-shift-v')
  })
})

describe('PasteService', () => {
  it('writes the text, sends Ctrl+V, and restores the clipboard only after the settle delay', async () => {
    const t = setup()
    await t.svc.paste('hello', opts)
    expect(t.keys).toEqual(['ctrl+v'])
    expect(t.clipboard).toBe('hello') // still there while the target reads it
    await vi.advanceTimersByTimeAsync(RESTORE_DELAY_MS - 50)
    expect(t.clipboard).toBe('hello')
    await vi.advanceTimersByTimeAsync(100)
    expect(t.clipboard).toBe('user clipboard')
  })

  it('passes the clipboard history choice to the write', async () => {
    const t = setup()
    const seen: unknown[] = []
    const write = t.ports.setText
    t.ports.setText = (text, keep) => (seen.push(keep), write(text))
    await t.svc.paste('hello', { ...opts, keepInHistory: true })
    expect(seen).toEqual([true])
  })

  it('does not restore over something the user copied meanwhile', async () => {
    const t = setup()
    await t.svc.paste('hello', opts)
    t.userCopies('new copy')
    await vi.advanceTimersByTimeAsync(RESTORE_DELAY_MS + 50)
    expect(t.clipboard).toBe('new copy')
  })

  it('leaves the transcript on the clipboard when restoring is off', async () => {
    const t = setup()
    await t.svc.paste('hello', { ...opts, restoreClipboard: false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(t.clipboard).toBe('hello')
  })

  it('uses Ctrl+Shift+V for terminals that need it', async () => {
    const t = setup()
    t.setForeground('mintty.exe')
    await t.svc.paste('ls -la', opts)
    expect(t.keys).toEqual(['ctrl+shift+v'])
  })

  it('presses Enter after pasting when auto-submit is on', async () => {
    const t = setup()
    const p = t.svc.paste('send it', { ...opts, autoSubmit: true })
    await vi.advanceTimersByTimeAsync(200)
    await p
    expect(t.keys).toEqual(['ctrl+v', 'enter'])
  })

  it('waits for the hotkey to be released before pasting', async () => {
    const t = setup()
    t.setHotkeyDown(true)
    const p = t.svc.paste('hello', opts)
    await vi.advanceTimersByTimeAsync(300)
    expect(t.keys).toEqual([])
    t.setHotkeyDown(false)
    await vi.advanceTimersByTimeAsync(50)
    await p
    expect(t.keys).toEqual(['ctrl+v'])
  })

  it('pastes anyway if the hotkey never comes up', async () => {
    const t = setup()
    t.setHotkeyDown(true)
    const p = t.svc.paste('hello', opts)
    await vi.advanceTimersByTimeAsync(KEYS_UP_WAIT_MS + 100)
    await p
    expect(t.keys).toEqual(['ctrl+v'])
  })

  it('a second paste first restores the first, so the transcript is never snapshotted as the user clipboard', async () => {
    const t = setup('original')
    await t.svc.paste('first', opts)
    await vi.advanceTimersByTimeAsync(100) // restore still pending
    await t.svc.paste('second', opts)
    expect(t.clipboard).toBe('second')
    await vi.advanceTimersByTimeAsync(RESTORE_DELAY_MS + 100)
    expect(t.clipboard).toBe('original')
  })

  it('if the keystroke cannot be sent, the clipboard is given back immediately and the error surfaces', async () => {
    const t = setup()
    t.failKeys(true)
    await expect(t.svc.paste('hello', opts)).rejects.toThrow('blocked')
    expect(t.clipboard).toBe('user clipboard')
  })

  it('flushPendingRestore restores right away (used when quitting)', async () => {
    const t = setup()
    await t.svc.paste('hello', opts)
    await t.svc.flushPendingRestore()
    expect(t.clipboard).toBe('user clipboard')
    await vi.advanceTimersByTimeAsync(2000) // the timer must not restore twice or throw
    expect(t.clipboard).toBe('user clipboard')
  })

  it('a busy clipboard on snapshot: retries, then still pastes the text and says the old clipboard was not kept', async () => {
    const t = setup()
    t.ports.snapshot = async () => {
      throw new Error('The clipboard is in use by another app.')
    }
    const p = t.svc.paste('hello', opts)
    await vi.advanceTimersByTimeAsync(2000)
    const r = await p
    expect(t.keys).toEqual(['ctrl+v'])
    expect(t.clipboard).toBe('hello')
    expect(r.note).toMatch(/busy/)
  })

  it('a clipboard that is busy only briefly is retried and the user clipboard is still restored', async () => {
    const t = setup()
    const real = t.ports.snapshot
    let fails = 2
    t.ports.snapshot = async () => {
      if (fails-- > 0) throw new Error('busy')
      return real()
    }
    const p = t.svc.paste('hello', opts)
    await vi.advanceTimersByTimeAsync(500)
    expect((await p).note).toBeUndefined()
    await vi.advanceTimersByTimeAsync(RESTORE_DELAY_MS + 50)
    expect(t.clipboard).toBe('user clipboard')
  })

  it('a lossy snapshot is reported', async () => {
    const t = setup()
    const real = t.ports.snapshot
    t.ports.snapshot = async () => ({ ...(await real()), lossy: true })
    const r = await t.svc.paste('hello', opts)
    expect(r.note).toMatch(/could not fully save/)
  })

  it('a lossy snapshot with nothing saved is not "restored" (that would only empty the clipboard)', async () => {
    const t = setup()
    t.ports.snapshot = async () => ({ content: '', empty: true, lossy: true })
    await t.svc.paste('hello', opts)
    await vi.advanceTimersByTimeAsync(RESTORE_DELAY_MS + 50)
    expect(t.clipboard).toBe('hello')
  })

  it('if the clipboard write fails, the saved clipboard is restored and the error points at the tray copy', async () => {
    const t = setup()
    let restored = 0
    const restore = t.ports.restore
    t.ports.restore = async (s) => {
      restored++
      return restore(s)
    }
    t.ports.setText = async () => {
      throw new Error('disk on fire')
    }
    const p = t.svc.paste('hello', opts)
    const assertion = expect(p).rejects.toThrow(/Copy last dictation/)
    await vi.advanceTimersByTimeAsync(2000)
    await assertion
    expect(restored).toBe(1)
    expect(t.clipboard).toBe('user clipboard')
    expect(t.keys).toEqual([])
  })
})

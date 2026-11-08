import { createRequire } from 'node:module'

/**
 * Push-to-talk key handling.
 *
 * Electron's globalShortcut only tells us the chord was pressed (and auto-repeats while it is held); it never
 * reports the release. So after the chord fires we poll GetAsyncKeyState every 20 ms until one of its keys is
 * up. The poll runs ONLY while a dictation key is down, never continuously.
 */

const MODIFIER_VK: Record<string, number> = {
  Control: 0x11,
  Ctrl: 0x11,
  CommandOrControl: 0x11,
  CmdOrCtrl: 0x11,
  Alt: 0x12,
  Shift: 0x10,
  Super: 0x5b,
  Meta: 0x5b
}

const NAMED_VK: Record<string, number> = {
  Space: 0x20,
  Tab: 0x09,
  Enter: 0x0d,
  Backspace: 0x08,
  Delete: 0x2e,
  Insert: 0x2d,
  Home: 0x24,
  End: 0x23,
  PageUp: 0x21,
  PageDown: 0x22,
  Left: 0x25,
  Up: 0x26,
  Right: 0x27,
  Down: 0x28,
  Escape: 0x1b,
  Plus: 0xbb,
  Equal: 0xbb,
  Minus: 0xbd,
  Comma: 0xbc,
  Period: 0xbe,
  Slash: 0xbf,
  Backquote: 0xc0,
  Semicolon: 0xba,
  Quote: 0xde,
  Backslash: 0xdc
}

/** Windows virtual-key codes for every key of an Electron accelerator, or null if one is unknown. */
export function acceleratorToVks(accelerator: string): number[] | null {
  const out: number[] = []
  for (const part of accelerator.split('+')) {
    if (part in MODIFIER_VK) out.push(MODIFIER_VK[part])
    else if (part in NAMED_VK) out.push(NAMED_VK[part])
    else if (/^[A-Za-z]$/.test(part)) out.push(part.toUpperCase().charCodeAt(0))
    else if (/^[0-9]$/.test(part)) out.push(part.charCodeAt(0))
    else if (/^F([1-9]|1\d|2[0-4])$/.test(part)) out.push(0x70 + Number(part.slice(1)) - 1)
    else return null
  }
  return out.length > 0 ? out : null
}

export interface ChordDeps {
  vks: number[]
  isDown(vk: number): boolean
  setInterval(fn: () => void, ms: number): unknown
  clearInterval(handle: unknown): void
  onPress(): void
  onRelease(): void
  pollMs?: number
}

/** Turns "the hotkey fired" into press/release events by polling the keys until they are let go. */
export class ChordTracker {
  private timer: unknown = null

  constructor(private readonly d: ChordDeps) {}

  get active(): boolean {
    return this.timer !== null
  }

  /** Call from the globalShortcut callback (it also fires for key auto-repeat; those are ignored). */
  trigger(): void {
    if (this.timer !== null) return
    this.d.onPress()
    this.timer = this.d.setInterval(() => {
      if (this.d.vks.every((vk) => this.d.isDown(vk))) return
      this.stop()
      this.d.onRelease()
    }, this.d.pollMs ?? 20)
  }

  /** Stop watching without reporting a release (shutdown, shortcut changed). */
  stop(): void {
    if (this.timer !== null) this.d.clearInterval(this.timer)
    this.timer = null
  }
}

/** Real GetAsyncKeyState through koffi. Loaded on first use so users who never dictate never load it. */
export function createWindowsKeyReader(): (vk: number) => boolean {
  const koffi = createRequire(import.meta.url)('koffi') as typeof import('koffi')
  const user32 = koffi.load('user32.dll')
  const getAsyncKeyState = user32.func('short __stdcall GetAsyncKeyState(int vKey)')
  return (vk) => (getAsyncKeyState(vk) & 0x8000) !== 0
}

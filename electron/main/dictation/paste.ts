/**
 * Paste dictated text into the focused app, then give the user their clipboard back.
 *
 *  1. If an earlier restore is still pending, do it NOW so we never snapshot our own transcript.
 *  2. Snapshot the clipboard (every format), write the text, remember the clipboard sequence number.
 *  3. Wait until the dictation keys are released (a held Alt/Ctrl would turn Ctrl+V into something else).
 *  4. Send Ctrl+V (Ctrl+Shift+V for terminals that need it), optionally Enter.
 *  5. After a settle delay, restore the snapshot, but ONLY if the clipboard is still the text we wrote.
 *     If the user copied something in the meantime their copy wins and nothing is restored.
 *
 * Why not restore right away: the target reads the clipboard whenever its event loop gets to the paste
 * keystroke, so a restore that is too early makes it paste the OLD content (Handy issue #502).
 * Everything platform specific is injected, so the logic is unit-tested.
 */
import type { PasteMethod } from '../../../shared/dictation/settings'

export interface Snapshot {
  empty: boolean
}

export interface PastePorts<S extends Snapshot = Snapshot> {
  snapshot(): Promise<S>
  /** Replace the clipboard with `text`; returns the sequence number right after the write. */
  setText(text: string, keepInHistory?: boolean): Promise<number>
  restore(s: S): Promise<void>
  sequence(): number
  sendCtrlV(): void
  sendCtrlShiftV(): void
  sendEnter(): void
  /** Lower-case executable name of the focused app, or null. */
  foreground(): string | null
  /** True while any of the dictation hotkey's keys is physically down. */
  hotkeyDown(): boolean
  sleep(ms: number): Promise<void>
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(handle: unknown): void
  now(): number
}

export interface PasteOptions {
  method: PasteMethod
  restoreClipboard: boolean
  keepInHistory?: boolean
  autoSubmit: boolean
}

/** Terminal emulators where Ctrl+V is not "paste". (Windows Terminal and the console host accept Ctrl+V.) */
export const CTRL_SHIFT_V_APPS = new Set([
  'mintty.exe',
  'alacritty.exe',
  'wezterm-gui.exe',
  'kitty.exe',
  'hyper.exe',
  'tabby.exe',
  'terminus.exe',
  'ghostty.exe'
])

export function chooseChord(method: PasteMethod, foreground: string | null): 'ctrl-v' | 'ctrl-shift-v' {
  if (method === 'ctrl-v' || method === 'ctrl-shift-v') return method
  return foreground && CTRL_SHIFT_V_APPS.has(foreground) ? 'ctrl-shift-v' : 'ctrl-v'
}

/** Time after the paste keystroke before the clipboard is given back. */
export const RESTORE_DELAY_MS = 600
/** How long to wait for the hotkey to be released before pasting anyway. */
export const KEYS_UP_WAIT_MS = 1500

interface Pending<S> {
  snapshot: S
  wroteSequence: number
  timer: unknown
}

export class PasteService<S extends Snapshot = Snapshot> {
  private pending: Pending<S> | null = null

  constructor(private readonly p: PastePorts<S>) {}

  async paste(text: string, opts: PasteOptions): Promise<void> {
    await this.flushPendingRestore()

    const snapshot = opts.restoreClipboard ? await this.p.snapshot() : null
    const wroteSequence = await this.p.setText(text, opts.keepInHistory)

    await this.waitForKeysUp()

    const chord = chooseChord(opts.method, this.p.foreground())
    try {
      if (chord === 'ctrl-shift-v') this.p.sendCtrlShiftV()
      else this.p.sendCtrlV()
      if (opts.autoSubmit) {
        await this.p.sleep(120)
        this.p.sendEnter()
      }
    } catch (e) {
      // The keystroke never went out: give the clipboard back at once, the text is not pasted.
      if (snapshot && this.p.sequence() === wroteSequence) await this.p.restore(snapshot)
      throw e
    }

    if (snapshot) {
      const pending: Pending<S> = { snapshot, wroteSequence, timer: null }
      pending.timer = this.p.setTimer(() => void this.restoreNow(pending), RESTORE_DELAY_MS)
      this.pending = pending
    }
  }

  /** Restore anything still waiting (before the next paste, and when the app quits). */
  async flushPendingRestore(): Promise<void> {
    const pending = this.pending
    if (!pending) return
    this.p.clearTimer(pending.timer)
    await this.restoreNow(pending)
  }

  private async restoreNow(pending: Pending<S>): Promise<void> {
    if (this.pending !== pending) return
    this.pending = null
    // Someone else wrote to the clipboard since: their copy wins.
    if (this.p.sequence() !== pending.wroteSequence) return
    try {
      await this.p.restore(pending.snapshot)
    } catch {
      /* the clipboard was busy; leaving the transcript there is harmless */
    }
  }

  private async waitForKeysUp(): Promise<void> {
    const start = this.p.now()
    while (this.p.hotkeyDown() && this.p.now() - start < KEYS_UP_WAIT_MS) await this.p.sleep(15)
  }
}

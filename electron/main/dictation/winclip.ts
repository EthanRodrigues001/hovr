/**
 * Windows clipboard, keyboard injection and foreground-app lookup through koffi (no native build step).
 *
 * The clipboard is handled with the Win32 API instead of Electron's clipboard module because restoring
 * what the user had (text, rich text, images, files...) needs EVERY format back, and Electron can only
 * write one raw format at a time.
 *
 * Everything loads lazily on first use, so users who never dictate never load koffi or user32.
 */
import { createRequire } from 'node:module'
import { basename } from 'node:path'

type Koffi = typeof import('koffi')

const CF_UNICODETEXT = 13
const GMEM_MOVEABLE = 0x0002
/** Per-format size cap when snapshotting (as Handy): a huge format is skipped, not held in RAM. */
const MAX_FORMAT_BYTES = 64 * 1024 * 1024

/** GDI-handle and display-only formats cannot be copied as plain memory. Windows synthesizes them from CF_DIB. */
const SKIP_FORMATS = new Set([
  2, // CF_BITMAP (rebuilt from CF_DIB)
  3, // CF_METAFILEPICT
  9, // CF_PALETTE
  14, // CF_ENHMETAFILE
  0x80, // CF_OWNERDISPLAY
  0x81, // CF_DSPTEXT
  0x82, // CF_DSPBITMAP
  0x83, // CF_DSPMETAFILEPICT
  0x8e // CF_DSPENHMETAFILE
])

export interface SavedFormat {
  format: number
  data: Buffer
}

export interface Snapshot {
  formats: SavedFormat[]
  /** True when the clipboard held nothing we could save (empty, or only unsupported formats). */
  empty: boolean
  /** True when a format was left out (too large, unsupported, or delayed rendering failed): the restore is partial. */
  lossy: boolean
}

interface Api {
  koffi: Koffi
  OpenClipboard(h: null): boolean
  CloseClipboard(): boolean
  EmptyClipboard(): boolean
  EnumClipboardFormats(f: number): number
  GetClipboardData(f: number): unknown
  SetClipboardData(f: number, h: unknown): unknown
  GetClipboardSequenceNumber(): number
  RegisterClipboardFormatW(name: string): number
  GlobalSize(h: unknown): number
  GlobalLock(h: unknown): unknown
  GlobalUnlock(h: unknown): boolean
  GlobalAlloc(flags: number, bytes: number): unknown
  GlobalFree(h: unknown): unknown
  /** Copy native memory into a Buffer / a Buffer into native memory (koffi views are forbidden in Electron). */
  copyOut(dest: Buffer, src: unknown, n: number): void
  copyIn(dest: unknown, src: Buffer, n: number): void
  SendInput(n: number, inputs: unknown[], size: number): number
  inputSize: number
  GetForegroundWindow(): unknown
  GetWindowThreadProcessId(h: unknown, pid: number[]): number
  OpenProcess(access: number, inherit: boolean, pid: number): unknown
  CloseHandle(h: unknown): boolean
  QueryFullProcessImageNameW(h: unknown, flags: number, buf: Uint16Array, size: number[]): boolean
}

let api: Api | null = null

function load(): Api {
  if (api) return api
  const koffi = createRequire(import.meta.url)('koffi') as Koffi
  const user32 = koffi.load('user32.dll')
  const kernel32 = koffi.load('kernel32.dll')
  const KEYBDINPUT = koffi.struct('KEYBDINPUT', {
    wVk: 'uint16',
    wScan: 'uint16',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr_t'
  })
  const MOUSEINPUT = koffi.struct('MOUSEINPUT', {
    dx: 'int32',
    dy: 'int32',
    mouseData: 'uint32',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr_t'
  })
  const INPUT = koffi.struct('INPUT', { type: 'uint32', u: koffi.union('INPUT_U', { mi: MOUSEINPUT, ki: KEYBDINPUT }) })
  api = {
    koffi,
    OpenClipboard: user32.func('bool __stdcall OpenClipboard(void *hWndNewOwner)'),
    CloseClipboard: user32.func('bool __stdcall CloseClipboard()'),
    EmptyClipboard: user32.func('bool __stdcall EmptyClipboard()'),
    EnumClipboardFormats: user32.func('uint32 __stdcall EnumClipboardFormats(uint32 format)'),
    GetClipboardData: user32.func('void *__stdcall GetClipboardData(uint32 format)'),
    SetClipboardData: user32.func('void *__stdcall SetClipboardData(uint32 format, void *hMem)'),
    GetClipboardSequenceNumber: user32.func('uint32 __stdcall GetClipboardSequenceNumber()'),
    RegisterClipboardFormatW: user32.func('uint32 __stdcall RegisterClipboardFormatW(str16 name)'),
    GlobalSize: kernel32.func('uintptr_t __stdcall GlobalSize(void *hMem)'),
    GlobalLock: kernel32.func('void *__stdcall GlobalLock(void *hMem)'),
    GlobalUnlock: kernel32.func('bool __stdcall GlobalUnlock(void *hMem)'),
    GlobalAlloc: kernel32.func('void *__stdcall GlobalAlloc(uint32 uFlags, uintptr_t dwBytes)'),
    GlobalFree: kernel32.func('void *__stdcall GlobalFree(void *hMem)'),
    copyOut: kernel32.func('void __stdcall RtlMoveMemory(_Out_ uint8_t *dest, void *src, uintptr_t n)'),
    copyIn: kernel32.func('void __stdcall RtlMoveMemory(void *dest, uint8_t *src, uintptr_t n)'),
    SendInput: user32.func('uint32 __stdcall SendInput(uint32 cInputs, INPUT *pInputs, int cbSize)'),
    inputSize: koffi.sizeof(INPUT),
    GetForegroundWindow: user32.func('void *__stdcall GetForegroundWindow()'),
    GetWindowThreadProcessId: user32.func('uint32 __stdcall GetWindowThreadProcessId(void *hWnd, _Out_ uint32_t *pid)'),
    OpenProcess: kernel32.func('void *__stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
    CloseHandle: kernel32.func('bool __stdcall CloseHandle(void *h)'),
    QueryFullProcessImageNameW: kernel32.func(
      'bool __stdcall QueryFullProcessImageNameW(void *h, uint32 flags, _Out_ uint16_t *name, _Inout_ uint32_t *size)'
    )
  } as unknown as Api
  return api
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Open the clipboard, retrying briefly because clipboard managers and other apps hold it for a moment. */
async function openClipboard(): Promise<Api> {
  const a = load()
  for (let i = 0; i < 20; i++) {
    if (a.OpenClipboard(null)) return a
    await sleep(15)
  }
  throw new Error('The clipboard is in use by another app.')
}

export function clipboardSequence(): number {
  return load().GetClipboardSequenceNumber()
}

/** Copy every memory-backed format on the clipboard. */
export async function snapshotClipboard(): Promise<Snapshot> {
  const a = await openClipboard()
  try {
    const formats: SavedFormat[] = []
    let lossy = false
    for (let f = a.EnumClipboardFormats(0); f !== 0; f = a.EnumClipboardFormats(f)) {
      if (SKIP_FORMATS.has(f)) {
        if (f !== 2) lossy = true // CF_BITMAP is rebuilt from CF_DIB by Windows
        continue
      }
      if (f >= 0x300 && f <= 0x3ff) {
        lossy = true // GDI object handles, not memory
        continue
      }
      const h = a.GetClipboardData(f)
      if (!h) {
        lossy = true // delayed rendering the owner could not satisfy
        continue
      }
      const size = a.GlobalSize(h)
      if (size <= 0 || size > MAX_FORMAT_BYTES) {
        lossy = true
        continue
      }
      const p = a.GlobalLock(h)
      if (!p) {
        lossy = true
        continue
      }
      try {
        const data = Buffer.alloc(size)
        a.copyOut(data, p, size)
        formats.push({ format: f, data })
      } finally {
        a.GlobalUnlock(h)
      }
    }
    return { formats, empty: formats.length === 0, lossy }
  } finally {
    a.CloseClipboard()
  }
}

function allocFrom(a: Api, data: Buffer): unknown {
  const h = a.GlobalAlloc(GMEM_MOVEABLE, data.length)
  if (!h) throw new Error('Out of memory while writing the clipboard.')
  const p = a.GlobalLock(h)
  if (!p) {
    a.GlobalFree(h)
    throw new Error('Could not lock clipboard memory.')
  }
  a.copyIn(p, data, data.length)
  a.GlobalUnlock(h)
  return h
}

/**
 * Tell Windows (clipboard history, cloud clipboard) and clipboard managers to ignore what we put on the clipboard.
 * Our paste writes the dictated text and later restores yours; without this both show up in Win+V history
 * (and the restored item appears a second time). Must be called while the clipboard is open, after Empty.
 */
function markPrivate(a: Api, keepInHistory = false): void {
  const flags: Array<[string, number]> = [
    ['ExcludeClipboardContentFromMonitorProcessing', 1],
    ['CanIncludeInClipboardHistory', 0],
    ['CanUploadToCloudClipboard', 0]
  ]
  // Keeping history still blocks cloud sync: the last flag only.
  for (const [name, value] of keepInHistory ? flags.slice(2) : flags) {
    try {
      const fmt = a.RegisterClipboardFormatW(name)
      if (!fmt) continue
      const dword = Buffer.alloc(4)
      dword.writeUInt32LE(value)
      const h = allocFrom(a, dword)
      if (!a.SetClipboardData(fmt, h)) a.GlobalFree(h)
    } catch {
      // best effort: a clipboard that cannot take the marker still works
    }
  }
}

/** Replace the clipboard with plain text. Returns the clipboard sequence number after the write. */
export async function setClipboardText(text: string, keepInHistory = false): Promise<number> {
  const a = await openClipboard()
  try {
    a.EmptyClipboard()
    const buf = Buffer.from(text + '\0', 'utf16le')
    const h = allocFrom(a, buf)
    if (!a.SetClipboardData(CF_UNICODETEXT, h)) {
      a.GlobalFree(h)
      throw new Error('Could not write to the clipboard.')
    }
    markPrivate(a, keepInHistory)
  } finally {
    a.CloseClipboard()
  }
  return a.GetClipboardSequenceNumber()
}

/** Put a snapshot back (an empty snapshot empties the clipboard). */
export async function restoreClipboard(s: Snapshot): Promise<void> {
  const a = await openClipboard()
  try {
    a.EmptyClipboard()
    for (const f of s.formats) {
      const h = allocFrom(a, f.data)
      if (!a.SetClipboardData(f.format, h)) a.GlobalFree(h)
    }
    if (s.formats.length > 0) markPrivate(a)
  } finally {
    a.CloseClipboard()
  }
}

export async function readClipboardText(): Promise<string | null> {
  const a = await openClipboard()
  try {
    const h = a.GetClipboardData(CF_UNICODETEXT)
    if (!h) return null
    const size = a.GlobalSize(h)
    const p = a.GlobalLock(h)
    if (!p) return null
    try {
      const bytes = Buffer.alloc(size)
      a.copyOut(bytes, p, size)
      const raw = bytes.toString('utf16le')
      const end = raw.indexOf('\0')
      return end >= 0 ? raw.slice(0, end) : raw
    } finally {
      a.GlobalUnlock(h)
    }
  } finally {
    a.CloseClipboard()
  }
}

// ---- keyboard ---------------------------------------------------------------------------------------

const KEYEVENTF_KEYUP = 0x0002
const VK_CONTROL = 0x11
const VK_SHIFT = 0x10
const VK_V = 0x56
const VK_RETURN = 0x0d

function key(vk: number, up: boolean): unknown {
  return { type: 1, u: { ki: { wVk: vk, wScan: 0, dwFlags: up ? KEYEVENTF_KEYUP : 0, time: 0, dwExtraInfo: 0 } } }
}

function send(vks: number[]): void {
  const a = load()
  // Press in order, release in reverse.
  const events = [...vks.map((vk) => key(vk, false)), ...[...vks].reverse().map((vk) => key(vk, true))]
  const sent = a.SendInput(events.length, events, a.inputSize)
  if (sent !== events.length) throw new Error('Windows blocked the keystrokes (is the target app running as administrator?).')
}

export const sendCtrlV = (): void => send([VK_CONTROL, VK_V])
export const sendCtrlShiftV = (): void => send([VK_CONTROL, VK_SHIFT, VK_V])
export const sendEnter = (): void => send([VK_RETURN])

// ---- foreground app ---------------------------------------------------------------------------------

/** Lower-case executable name of the focused window's process (e.g. "windowsterminal.exe"), or null. */
export function foregroundProcessName(): string | null {
  const a = load()
  const hwnd = a.GetForegroundWindow()
  if (!hwnd) return null
  const pid = [0]
  a.GetWindowThreadProcessId(hwnd, pid)
  if (!pid[0]) return null
  const proc = a.OpenProcess(0x1000, false, pid[0]) // PROCESS_QUERY_LIMITED_INFORMATION
  if (!proc) return null
  try {
    const buf = new Uint16Array(1040)
    const size = [buf.length]
    if (!a.QueryFullProcessImageNameW(proc, 0, buf, size)) return null
    return basename(Buffer.from(buf.buffer, 0, size[0] * 2).toString('utf16le')).toLowerCase()
  } finally {
    a.CloseHandle(proc)
  }
}

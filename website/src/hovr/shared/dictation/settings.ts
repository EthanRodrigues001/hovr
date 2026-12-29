/**
 * Dictation settings: types, defaults and validation. Pure (no Electron), unit-tested.
 * Every field falls back to its default on its own, so one bad value never resets the rest.
 */
import type { DictationMode } from './controller'
import { DEFAULT_MODEL_ID, type Quant } from './models'
import type { EngineBackend } from './engineProtocol'

export type NotchAnimation = 'bolt' | 'arc' | 'silk' | 'strands' | 'dotscope'
export type Accent = 'ice' | 'mint' | 'amber' | 'violet' | 'rose' | 'mono'
export type Background = 'none' | 'contours' | 'contoursFine' | 'ripples'
export type DitherMethod = 'none' | 'bayer2' | 'bayer4' | 'bayer8' | 'blueNoise' | 'atkinson'
export type PillLayout = 'text' | 'escHint'
export type PasteMethod = 'auto' | 'ctrl-v' | 'ctrl-shift-v'

export interface DictationSettings {
  /** Master switch. Off = no engine, no window, no key polling: zero cost. */
  enabled: boolean
  /** The first-run setup tour was finished. Dictation stays off until the person turns it on or finishes the tour. */
  setupDone: boolean
  /** The setup window has been shown once, so it does not reopen at every launch. */
  setupSeen: boolean
  mode: DictationMode
  /** Electron accelerator for the dictation chord, e.g. "Control+Alt+Space". */
  shortcut: string
  /** hold-or-tap: holds at least this long count as a hold, shorter as a tap. */
  holdThresholdMs: number
  /** Extra audio kept after the key is released so the last word is not cut. */
  tailMs: number

  modelId: string
  /** 'auto' = Q8_0 with a GPU, Q4_K_M without. */
  quant: Quant | 'auto'
  backend: EngineBackend
  /** Engine exits after this many idle minutes (frees RAM). 0 = keep it loaded. */
  idleUnloadMinutes: number

  /** Empty = system default microphone. */
  microphoneId: string

  pasteMethod: PasteMethod
  restoreClipboard: boolean
  /** Dictations show up in Win+V history (never synced to the cloud). */
  keepInHistory: boolean
  /** Press Enter after pasting. */
  autoSubmit: boolean

  removeFillers: boolean
  /** Names and terms the speech model tends to get wrong ("hovr"). */
  vocabulary: string[]

  // ---- appearance (Settings > Appearance) ----
  showPill: boolean
  notchAnimation: NotchAnimation
  accent: Accent
  notchBackground: Background
  dither: DitherMethod
  pillLayout: PillLayout
  pillBackground: Background
  /** Dither background behind the everyday (collapsed) notch. */
  baseBackground: Background
}

export const DEFAULT_DICTATION: DictationSettings = {
  enabled: false,
  setupDone: false,
  setupSeen: false,
  mode: 'hold-or-tap',
  shortcut: 'Control+Space',
  holdThresholdMs: 300,
  tailMs: 200,
  modelId: DEFAULT_MODEL_ID,
  quant: 'auto',
  backend: 'auto',
  idleUnloadMinutes: 2,
  microphoneId: '',
  pasteMethod: 'auto',
  restoreClipboard: true,
  keepInHistory: false,
  autoSubmit: false,
  removeFillers: true,
  vocabulary: [],
  showPill: true,
  notchAnimation: 'bolt',
  accent: 'ice',
  notchBackground: 'contours',
  dither: 'bayer4',
  pillLayout: 'text',
  pillBackground: 'contours',
  baseBackground: 'none'
}

export const MAX_VOCABULARY = 500
export const MAX_VOCABULARY_ENTRY = 160

const MODES: readonly DictationMode[] = ['hold', 'toggle', 'hold-or-tap']
const QUANTS: ReadonlyArray<Quant | 'auto'> = ['auto', 'Q8_0', 'Q5_K_M', 'Q4_K_M']
const BACKENDS: readonly EngineBackend[] = ['auto', 'cpu', 'vulkan']
const ANIMATIONS: readonly NotchAnimation[] = ['bolt', 'arc', 'silk', 'strands', 'dotscope']
const ACCENTS: readonly Accent[] = ['ice', 'mint', 'amber', 'violet', 'rose', 'mono']
const BACKGROUNDS: readonly Background[] = ['none', 'contours', 'contoursFine', 'ripples']
const DITHERS: readonly DitherMethod[] = ['none', 'bayer2', 'bayer4', 'bayer8', 'blueNoise', 'atkinson']
const LAYOUTS: readonly PillLayout[] = ['text', 'escHint']
const PASTES: readonly PasteMethod[] = ['auto', 'ctrl-v', 'ctrl-shift-v']

/** Accelerators we accept: modifiers plus one key, e.g. "Control+Alt+Space", "F9". Not a full parser. */
export function isValidShortcut(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 60) return false
  const parts = v.split('+')
  if (parts.some((p) => p.trim() === '')) return false
  const mods = new Set(['Control', 'Ctrl', 'Alt', 'Shift', 'Super', 'Meta', 'CommandOrControl', 'CmdOrCtrl'])
  const key = parts[parts.length - 1]
  const modifiers = parts.slice(0, -1)
  if (!modifiers.every((m) => mods.has(m))) return false
  if (mods.has(key)) return false
  return /^[A-Za-z0-9]$|^F([1-9]|1\d|2[0-4])$|^(Space|Tab|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Up|Down|Left|Right|Escape|Plus|Minus|Equal|Backquote|Comma|Period|Slash|Backslash|Semicolon|Quote)$/.test(key)
}

/** Clean a vocabulary list: trimmed, de-duplicated (case-insensitive), bounded. */
export function sanitizeVocabulary(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of v) {
    if (typeof item !== 'string') continue
    const t = item.replace(/\s+/g, ' ').trim()
    if (!t || t.length > MAX_VOCABULARY_ENTRY) continue
    const k = t.split('|')[0].trim().toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(t)
    if (out.length >= MAX_VOCABULARY) break
  }
  return out
}

/** Build valid DictationSettings from untrusted input layered over `base`. */
export function sanitizeDictation(base: DictationSettings, input: unknown): DictationSettings {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { ...base }
  const i = input as Record<string, unknown>
  const has = (k: keyof DictationSettings): boolean => k in i
  const bool = <K extends keyof DictationSettings>(k: K): DictationSettings[K] =>
    has(k) && typeof i[k] === 'boolean' ? (i[k] as DictationSettings[K]) : base[k]
  const oneOf = <K extends keyof DictationSettings>(k: K, list: readonly unknown[]): DictationSettings[K] =>
    has(k) && list.includes(i[k]) ? (i[k] as DictationSettings[K]) : base[k]
  const int = (k: keyof DictationSettings, min: number, max: number): number => {
    const v = i[k]
    if (!has(k) || typeof v !== 'number' || !Number.isFinite(v)) return base[k] as number
    return Math.min(max, Math.max(min, Math.round(v)))
  }
  const str = (k: keyof DictationSettings, max: number): string =>
    has(k) && typeof i[k] === 'string' && (i[k] as string).length <= max ? (i[k] as string) : (base[k] as string)

  const modelId = has('modelId') && typeof i.modelId === 'string' && i.modelId.length > 0 && i.modelId.length <= 200 ? i.modelId : base.modelId
  return {
    enabled: bool('enabled'),
    setupDone: bool('setupDone'),
    setupSeen: bool('setupSeen'),
    mode: oneOf('mode', MODES),
    shortcut: has('shortcut') && isValidShortcut(i.shortcut) ? i.shortcut : base.shortcut,
    holdThresholdMs: int('holdThresholdMs', 150, 1000),
    tailMs: int('tailMs', 0, 1000),
    modelId,
    quant: oneOf('quant', QUANTS),
    backend: oneOf('backend', BACKENDS),
    idleUnloadMinutes: int('idleUnloadMinutes', 0, 240),
    microphoneId: str('microphoneId', 300),
    pasteMethod: oneOf('pasteMethod', PASTES),
    restoreClipboard: bool('restoreClipboard'),
    keepInHistory: bool('keepInHistory'),
    autoSubmit: bool('autoSubmit'),
    removeFillers: bool('removeFillers'),
    vocabulary: has('vocabulary') ? (sanitizeVocabulary(i.vocabulary) ?? base.vocabulary) : base.vocabulary,
    showPill: bool('showPill'),
    notchAnimation: oneOf('notchAnimation', ANIMATIONS),
    accent: oneOf('accent', ACCENTS),
    notchBackground: oneOf('notchBackground', BACKGROUNDS),
    dither: oneOf('dither', DITHERS),
    pillLayout: oneOf('pillLayout', LAYOUTS),
    pillBackground: oneOf('pillBackground', BACKGROUNDS),
    baseBackground: oneOf('baseBackground', BACKGROUNDS)
  }
}

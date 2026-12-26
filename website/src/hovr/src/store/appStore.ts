/**
 * Renderer state store (Zustand).
 *
 * The main process is the source of truth for settings and usage; the renderer
 * mostly applies what it is pushed and keeps view state (open, which view/tab).
 */
import { create } from 'zustand'
import { edge } from '../lib/edge'
import type { Settings, UpdateStatus } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../shared/types'
import type { NotchMode } from '../dictation/ui/levelBus'
import type { AgentEvent } from '../../shared/agentState'
import type { ProviderId, ProviderStatus, UsageLimits, UsageState, LimitBack } from '../../shared/usage'

/** A transient user-facing notice shown as a toast. */
export interface ToastMsg {
  id: string
  message: string
  tone: 'info' | 'error'
}

export type View = 'usage' | 'settings' | 'analytics'
export type SettingsTab = 'home' | 'providers' | 'general' | 'dictation' | 'dictation-models' | 'dictation-vocab' | 'dictation-output' | 'appearance' | 'notch' | 'dictation-look' | 'updates' | 'about'
export type AnalyticsTab = 'forecast' | 'spend' | 'timeline' | 'monitor'

interface AppState {
  settings: Settings
  version: string
  /** True until the first `state:load` resolves. */
  hydrated: boolean

  usage: Partial<Record<ProviderId, UsageLimits>>
  providers: ProviderStatus[]
  /** True while a manual refresh is in flight. */
  refreshing: boolean

  /** Whether the notch is expanded. */
  open: boolean
  view: View
  settingsTab: SettingsTab
  analyticsTab: AnalyticsTab
  /** Height Forecast and Spend need, so the panel ends where they do; null = full height. */
  analyticsH: number | null

  /** A limit that just came back, waiting for the closed notch to play it. */
  back: LimitBack | null
  /** An agent that just finished or is waiting, for the closed notch to play once. */
  agent: AgentEvent | null
  toasts: ToastMsg[]
  updateStatus: UpdateStatus
  /** What the notch shows for dictation ('off' = the normal chips). */
  dictMode: NotchMode
  setDictMode: (mode: NotchMode) => void

  hydrate: () => Promise<void>
  setSettings: (next: Settings) => void
  patchSettings: (patch: Partial<Settings>) => Promise<void>
  setUsageState: (state: UsageState) => void
  refresh: () => Promise<void>

  setOpen: (open: boolean) => void
  openSettings: (tab?: SettingsTab) => void
  openAnalytics: (tab?: AnalyticsTab) => void
  showUsage: () => void
  setAnalyticsTab: (tab: AnalyticsTab) => void
  setSettingsTab: (tab: SettingsTab) => void

  /** The dictation setup tour; null when closed. `prevEnabled` is restored if the person leaves before finishing. */
  setup: { prevEnabled: boolean } | null
  startSetup: () => void
  endSetup: (finished: boolean) => void

  pushToast: (toast: ToastMsg) => void
  dismissToast: (id: string) => void

  setUpdateStatus: (status: UpdateStatus) => void
  checkForUpdates: () => Promise<void>
  installUpdate: () => Promise<void>
}

const TOAST_MS = 3500

export const useStore = create<AppState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  version: '',
  hydrated: false,

  usage: {},
  providers: [],
  refreshing: false,

  open: false,
  view: 'usage',
  settingsTab: 'home',
  analyticsTab: 'forecast',
  analyticsH: null,

  back: null,
  agent: null,
  toasts: [],
  updateStatus: { phase: 'idle' },
  dictMode: 'off',
  setDictMode: (dictMode) => set({ dictMode }),

  async hydrate() {
    const [{ settings, version }, usage, updateStatus] = await Promise.all([edge.loadState(), edge.getUsage(), edge.getUpdateStatus()])
    set({ settings, version, usage: usage.usage, providers: usage.providers, updateStatus, hydrated: true })
  },

  setSettings: (next) => set({ settings: next }),

  async patchSettings(patch) {
    // Optimistic: the UI reflects the change immediately; main's reply is authoritative.
    set((s) => ({ settings: { ...s.settings, ...patch } }))
    set({ settings: await edge.updateSettings(patch) })
  },

  setUsageState: (state) => set({ usage: state.usage, providers: state.providers }),

  async refresh() {
    if (get().refreshing) return
    set({ refreshing: true })
    try {
      const state = await edge.refreshUsage()
      set({ usage: state.usage, providers: state.providers })
    } finally {
      set({ refreshing: false })
    }
  },

  setOpen: (open) => set(open ? { open } : { open, view: 'usage' }),
  openSettings: (tab) => set({ open: true, view: 'settings', settingsTab: tab ?? 'home' }),
  openAnalytics: (tab) => set({ open: true, view: 'analytics', ...(tab ? { analyticsTab: tab } : {}) }),
  showUsage: () => set({ view: 'usage' }),
  setAnalyticsTab: (analyticsTab) => set({ analyticsTab }),
  setSettingsTab: (settingsTab) => set({ settingsTab }),

  setup: null,
  startSetup: () => {
    if (get().setup) return
    set({ open: true, view: 'settings', settingsTab: 'dictation', setup: { prevEnabled: get().settings.dictation.enabled } })
  },
  endSetup: (finished) => {
    const cur = get().setup
    set({ setup: null })
    if (!cur || finished) return
    // Left early: put the master switch back the way it was (the tour turns it on so the microphone check can run).
    const d = get().settings.dictation
    if (d.enabled !== cur.prevEnabled) void get().patchSettings({ dictation: { ...d, enabled: cur.prevEnabled } })
  },

  pushToast: (toast) => {
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.id !== toast.id), toast] }))
    setTimeout(() => get().dismissToast(toast.id), TOAST_MS)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setUpdateStatus: (updateStatus) => set({ updateStatus }),
  checkForUpdates: () => edge.checkForUpdates(),
  installUpdate: () => edge.installUpdate()
}))

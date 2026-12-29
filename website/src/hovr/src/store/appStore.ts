/**
 * Renderer state store (Zustand).
 *
 * The main process is the source of truth for settings and usage; the renderer
 * mostly applies what it is pushed and keeps view state (open, which view/tab).
 */
import type { AccountStatus, PendingAccount } from '../../shared/accounts'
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
  accounts: AccountStatus[]
  pendingAccount?: PendingAccount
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
  /** Merge into the CURRENT dictation settings (not a render-time copy), so quick successive changes both land. */
  patchDictation: (change: Partial<Settings['dictation']>) => Promise<void>
  setUsageState: (state: UsageState) => void
  refresh: () => Promise<void>

  setOpen: (open: boolean) => void
  openSettings: (tab?: SettingsTab) => void
  openAnalytics: (tab?: AnalyticsTab) => void
  showUsage: () => void
  setAnalyticsTab: (tab: AnalyticsTab) => void
  setSettingsTab: (tab: SettingsTab) => void

  /** Opens the voice typing setup window and closes the notch so it is not in the way. */
  startSetup: () => void

  pushToast: (toast: ToastMsg) => void
  dismissToast: (id: string) => void

  setUpdateStatus: (status: UpdateStatus) => void
  checkForUpdates: () => Promise<void>
  installUpdate: () => Promise<void>
}

const TOAST_MS = 3500
/** Toasts are only drawn while the notch is open, so the dismiss timer starts when one has actually been visible. */
const toastSeen = new Set<string>()
/** Only the newest patch's reply may overwrite the store; an older reply would snap the UI back. */
let patchSeq = 0

export const useStore = create<AppState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  version: '',
  hydrated: false,

  usage: {},
  providers: [],
  accounts: [],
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
    set({ settings, version, usage: usage.usage, providers: usage.providers, accounts: usage.accounts ?? [], pendingAccount: usage.pendingAccount, updateStatus, hydrated: true })
  },

  setSettings: (next) => set({ settings: next }),

  async patchSettings(patch) {
    // Optimistic: the UI reflects the change immediately; main's reply is authoritative.
    const before = get().settings
    const id = ++patchSeq
    set((s) => ({ settings: { ...s.settings, ...patch } }))
    try {
      const next = await edge.updateSettings(patch)
      if (id === patchSeq) set({ settings: next })
    } catch {
      if (id === patchSeq) set({ settings: before }) // main never accepted it
    }
  },
  patchDictation: (change) => get().patchSettings({ dictation: { ...get().settings.dictation, ...change } }),

  setUsageState: (state) => set({ usage: state.usage, providers: state.providers, accounts: state.accounts ?? [], pendingAccount: state.pendingAccount }),

  async refresh() {
    if (get().refreshing) return
    set({ refreshing: true })
    try {
      const state = await edge.refreshUsage()
      get().setUsageState(state)
    } finally {
      set({ refreshing: false })
    }
  },

  setOpen: (open) => {
    set(open ? { open } : { open, view: 'usage' })
  },
  openSettings: (tab) => set({ open: true, view: 'settings', settingsTab: tab ?? 'home' }),
  openAnalytics: (tab) => set({ open: true, view: 'analytics', ...(tab ? { analyticsTab: tab } : {}) }),
  showUsage: () => set({ view: 'usage' }),
  setAnalyticsTab: (analyticsTab) => set({ analyticsTab }),
  setSettingsTab: (settingsTab) => set({ settingsTab }),

  startSetup: () => {
    get().setOpen(false)
    void edge.openSetup()
  },

  pushToast: (toast) => {
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.id !== toast.id), toast] }))
    toastSeen.delete(toast.id)
    const arm = (ms: number) =>
      setTimeout(() => {
        const s = get()
        if (!s.toasts.some((t) => t.id === toast.id)) return toastSeen.delete(toast.id)
        if (!s.open) return arm(500)
        if (!toastSeen.has(toast.id)) {
          toastSeen.add(toast.id)
          return arm(TOAST_MS)
        }
        toastSeen.delete(toast.id)
        s.dismissToast(toast.id)
      }, ms)
    arm(250)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setUpdateStatus: (updateStatus) => set({ updateStatus }),
  checkForUpdates: () => edge.checkForUpdates(),
  installUpdate: () => edge.installUpdate()
}))

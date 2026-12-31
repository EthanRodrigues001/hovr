/**
 * Renderer notification hub.
 *
 * Every main -> renderer push goes through here so there is exactly one place
 * that knows how to reach the window and one place that respects the quitting
 * flag. Handlers should never call `webContents.send` directly.
 *
 * This used to also own the ItemStore and ClipboardWatcher. Both are gone with
 * the clipboard teardown; hovr's only persistent state is settings, which
 * `store/settings.ts` owns directly.
 */
import { loadSettings, saveSettings } from '../store/settings'
import type { Settings } from '../../shared/types'
import type { UsageState } from '../../shared/usage'
import { getMainWindow } from './window'
import { getSetupWindow } from './setupWindow'
import { runtime } from './config'

/** Send to the renderer if there is a live window to send to. */
function send(channel: string, ...args: unknown[]): void {
  if (runtime.quitting) return
  for (const win of [getMainWindow(), getSetupWindow()]) {
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(channel, ...args)
  }
}

export const pushState = {
  settings(next: Settings): void {
    send('state:settings', next)
  },
  usage(state: UsageState): void {
    send('usage:update', state)
  },
  limitBack(back: import('../../shared/usage').LimitBack): void {
    send('ui:limit-back', back)
  },
  agentPop(event: import('../../shared/agentState').AgentEvent): void {
    send('ui:agent-pop', event)
  },
  togglePanel(open?: boolean): void {
    send('window:toggle', open)
  },
  openSettings(tab?: string): void {
    send('window:open-settings', tab)
  },
  updateStatus(status: import('../../shared/types').UpdateStatus): void {
    send('app:update-status', status)
  },
  dictationProgress(p: import('../../shared/dictation/ipcTypes').DictationModelProgress): void {
    send('dictation:model-progress', p)
  },
  dictationStatus(s: import('../../shared/dictation/ipcTypes').DictationStatus): void {
    send('dictation:status-changed', s)
  },
  dictationUi(e: import('../../shared/dictation/ipcTypes').UiEvent): void {
    send('dictation:ui', e)
  },
  captureStart(req: { session: number; deviceId: string }): void {
    send('dictation:capture-start', req)
  },
  captureStop(req: { session: number }): void {
    send('dictation:capture-stop', req)
  },
  toast(toast: { id: string; message: string; tone: 'info' | 'error' }): void {
    send('ui:toast', toast)
  }
}

/** Re-export so handlers that mutate settings can broadcast from one import. */
export { loadSettings, saveSettings }

/**
 * Dev-only end-to-end check (never runs in a packaged app): drives one dictation through the real window,
 * microphone capture, engine process and session code, then prints the result and quits.
 *
 *   HOVR_DICTATION_SELFTEST=1 HOVR_MODEL_PATH=<gguf> electron . --user-data-dir=<tmp>
 *     --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<wav>
 */
import { BrowserWindow, app, clipboard } from 'electron'
import { loadSettings, saveSettings } from '../../store/settings'
import { getMainWindow } from '../window'
import * as dictation from './service'
import { warm as warmPill } from './pillWindow'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export async function runSelfTest(): Promise<void> {
  const secs = Number(process.env.HOVR_SELFTEST_SECS ?? 10)
  const win = getMainWindow()
  if (win && win.webContents.isLoading()) await new Promise<void>((r) => win.webContents.once('did-finish-load', () => r()))
  await sleep(500)
  saveSettings({ dictation: { ...loadSettings().dictation, enabled: true, mode: 'hold', tailMs: 300, vocabulary: ['hovr'], showPill: process.env.HOVR_SELFTEST_NOPILL !== '1' } })
  await dictation.applySettings()
  if (process.env.HOVR_SELFTEST_WARM === '1') { warmPill(); await sleep(2500) }
  // A real window with a focused text box to paste into, and a marker on the clipboard that must survive.
  const external = process.env.HOVR_SELFTEST_EXTERNAL === '1'
  const target = new BrowserWindow({ width: 500, height: 200, show: !external, webPreferences: { sandbox: true } })
  await target.loadURL('data:text/html,<textarea id=t autofocus style=width:90%25;height:80%25></textarea>')
  if (!external) {
    target.focus()
    target.webContents.focus()
  }
  await sleep(500)
  await clipboard.writeText('MARKER-CLIPBOARD-BEFORE')
  console.log('[selftest] foreground window focused:', target.isFocused())
  const s = dictation.debugSession()
  const t0 = Date.now()
  console.log('[selftest] press; target hasFocus:', await target.webContents.executeJavaScript('document.hasFocus()'))
  s.press()
  await sleep(secs * 1000)
  console.log(`[selftest] release after ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  s.release()
  for (let i = 0; i < 100 && s.controller.stage !== 'idle'; i++) await sleep(200)
  await sleep(300)
  console.log('[selftest] target focused now:', target.isFocused(), 'hasFocus:', await target.webContents.executeJavaScript('document.hasFocus() + " active=" + (document.activeElement && document.activeElement.id)'))
  const pasted = await target.webContents.executeJavaScript('document.getElementById("t").value')
  console.log('[selftest] PASTED INTO TEXT BOX:', JSON.stringify(pasted))
  console.log('[selftest] clipboard right after paste:', JSON.stringify((await clipboard.readText()).slice(0, 40)))
  await sleep(1200)
  console.log('[selftest] clipboard after restore delay:', JSON.stringify(await clipboard.readText()))
  console.log(`[selftest] RESULT: ${JSON.stringify(dictation.lastDictationText())} (stage ${s.controller.stage}, ${((Date.now() - t0) / 1000).toFixed(1)} s total)`)
  console.log('[selftest] status', JSON.stringify(dictation.status()))
  app.quit()
}

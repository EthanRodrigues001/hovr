/** The voice typing setup: an ordinary focusable window, separate from the notch. */
import { BrowserWindow, app, shell } from 'electron'
import { join } from 'node:path'
import { PATHS } from '../store/paths'

let win: BrowserWindow | null = null

export function getSetupWindow(): BrowserWindow | null {
  return win && !win.isDestroyed() ? win : null
}

/** Opens (or focuses) the window. `onClosed` runs once, however it was closed. */
export function openSetupWindow(onClosed: () => void): void {
  if (getSetupWindow()) {
    win!.show()
    win!.focus()
    return
  }
  win = new BrowserWindow({
    title: 'HOVR setup',
    icon: PATHS.icon(),
    width: 880,
    height: 560,
    useContentSize: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    // transparent: Windows draws no outline, and the page rounds its own corners
    transparent: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.once('ready-to-show', () => win?.show())
  win.on('closed', () => {
    win = null
    onClosed()
  })
  const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  if (dev) void win.loadURL(`${dev}?onboarding=1`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { query: { onboarding: '1' } })
}

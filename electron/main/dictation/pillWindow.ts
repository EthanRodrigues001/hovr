/**
 * The dictation pill window: a small transparent, click-through, never-focused window near the bottom of the screen.
 * It never takes focus (so the paste goes to the app you were typing in). To keep RAM low it is created on first use
 * and destroyed again after a minute of not being needed.
 */
import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'
import type { UiEvent } from '../../../shared/dictation/ipcTypes'
import { APP_CONFIG, runtime } from '../config'
import { PATHS } from '../../store/paths'
import { loadSettings } from '../../store/settings'
import { getMainWindow } from '../window'

const WIDTH = 460
const HEIGHT = 56
const BOTTOM_GAP = 28
const HIDE_DELAY_MS = 1500
const DESTROY_AFTER_MS = 60_000

let win: BrowserWindow | null = null
let ready = false
let queue: UiEvent[] = []
let hideTimer: ReturnType<typeof setTimeout> | null = null
let destroyTimer: ReturnType<typeof setTimeout> | null = null

function bounds(): { x: number; y: number; width: number; height: number } {
  const main = getMainWindow()
  const point = main && !main.isDestroyed() ? (() => { const b = main.getBounds(); return { x: b.x + b.width / 2, y: b.y + 10 } })() : screen.getCursorScreenPoint()
  const wa = screen.getDisplayNearestPoint(point).workArea
  return { x: Math.round(wa.x + (wa.width - WIDTH) / 2), y: Math.round(wa.y + wa.height - HEIGHT - BOTTOM_GAP), width: WIDTH, height: HEIGHT }
}

function create(): BrowserWindow {
  const w = new BrowserWindow({
    icon: PATHS.icon(),
    ...bounds(),
    show: false,
    frame: false,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    movable: false,
    resizable: false,
    transparent: true,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    backgroundColor: '#00000000',
    roundedCorners: false,
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  })
  w.setIgnoreMouseEvents(true, { forward: false })
  w.setAlwaysOnTop(true, 'screen-saver')
  ready = false
  w.webContents.once('did-finish-load', () => {
    ready = true
    for (const e of queue) w.webContents.send('dictation:ui', e)
    queue = []
  })
  if (APP_CONFIG.is.dev && process.env.ELECTRON_RENDERER_URL) void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}?pill=1`)
  else void w.loadFile(join(__dirname, '../renderer/index.html'), { query: { pill: '1' } })
  w.on('closed', () => {
    if (win === w) {
      win = null
      ready = false
    }
  })
  return w
}

function show(): void {
  if (destroyTimer) clearTimeout(destroyTimer)
  destroyTimer = null
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = null
  if (!win || win.isDestroyed()) win = create()
  else win.setBounds(bounds())
  win.showInactive()
  win.setAlwaysOnTop(true, 'screen-saver')
}

function scheduleHide(): void {
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    hideTimer = null
    if (win && !win.isDestroyed()) win.hide()
    if (destroyTimer) clearTimeout(destroyTimer)
    destroyTimer = setTimeout(destroy, DESTROY_AFTER_MS)
  }, HIDE_DELAY_MS)
}

/** Forward a dictation UI event to the pill and show/hide it as the phase changes. */
export function pillOnUi(e: UiEvent): void {
  if (runtime.quitting || !loadSettings().dictation.showPill) return
  if (e.type === 'phase') {
    if (e.phase === 'idle') scheduleHide()
    else show()
  }
  if (!win || win.isDestroyed()) return
  if (ready) win.webContents.send('dictation:ui', e)
  else if (e.type !== 'level') queue.push(e)
}

export function destroy(): void {
  if (hideTimer) clearTimeout(hideTimer)
  if (destroyTimer) clearTimeout(destroyTimer)
  hideTimer = destroyTimer = null
  queue = []
  if (win && !win.isDestroyed()) win.destroy()
  win = null
  ready = false
}

/** Create the (hidden) window ahead of time. */
export function warm(): void {
  if (!win || win.isDestroyed()) win = create()
}

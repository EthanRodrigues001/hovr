/**
 * System tray icon + context menu.
 *
 * The notch has no taskbar button and no window chrome, so the tray is the user's
 * handle on the app: show/hide, settings, refresh, which display the notch lives
 * on, and quit. The menu is rebuilt every time it opens so checkmarks and the
 * display list are always current.
 */
import { Menu, Tray, app, nativeImage, screen } from 'electron'
import { existsSync } from 'node:fs'
import { PATHS } from '../store/paths'
import { loadSettings, saveSettings } from '../store/settings'
import {
  getDisplayListOptions,
  popUpAndRetract,
  registerWindowRepositionListener,
  repositionWindow,
  setVisible
} from './window'
import { pushState } from './state'
import { refreshUsage } from './usageService'
import { runtime } from './config'
import { setPaused } from './pause'
import { applySettings as applyDictation, lastDictationText } from './dictation/service'
import { setClipboardText } from './dictation/winclip'
import { checkForUpdatesNow, getUpdateStatus, onUpdateStatusChange, quitAndInstallUpdate } from './updater'

let tray: Tray | null = null
let rebuildMenu: (() => void) | null = null
let baseImage: Electron.NativeImage | null = null

/** The tray icon with a small status dot in its corner (null = plain icon). Red while listening, blue while transcribing. */
export function setTrayDictationDot(state: 'listening' | 'processing' | null): void {
  if (!tray || !baseImage) return
  if (!state) {
    tray.setImage(baseImage)
    return
  }
  const { width, height } = baseImage.getSize()
  const buf = Buffer.from(baseImage.toBitmap()) // BGRA
  const [r, g, b] = state === 'listening' ? [255, 90, 90] : [138, 180, 255]
  const radius = Math.round(width * 0.22)
  const cx = width - radius - 1
  const cy = height - radius - 1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - cx, y - cy)
      if (d > radius) continue
      const i = (y * width + x) * 4
      buf[i] = b
      buf[i + 1] = g
      buf[i + 2] = r
      buf[i + 3] = 255
    }
  }
  tray.setImage(nativeImage.createFromBitmap(buf, { width, height }))
}

/** A tiny placeholder if no icon exists on disk (first run / dev). */
function fallbackIcon(): Electron.NativeImage {
  // 16x16 transparent PNG with a centered accent dot.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAW0lEQVR4AcXOMQ4AIQhF4eD9' +
      '/yWhVSChGAyMKlmJUqCYjCDxgi+gnqEVREe0g1FXuATdQI/CBXQMvABjgn0wAbJBHzPmJ2gB' +
      '1mYAAAAASUVORK5CYII=',
    'base64'
  )
  return nativeImage.createFromBuffer(png).resize({ width: 16, height: 16 })
}

export function createTray(): Tray {
  const iconPath = PATHS.trayIcon()
  // Windows draws tray icons at 16 logical px (32 physical on 2x), so hand it 32.
  const image = existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32, quality: 'best' })
    : fallbackIcon()
  baseImage = image
  tray = new Tray(image)
  tray.setToolTip('HOVR')

  function buildDisplaySubmenu(): Electron.MenuItemConstructorOptions[] {
    return getDisplayListOptions().map((d) => ({
      label: d.label,
      type: 'radio' as const,
      checked: d.isCurrent,
      click: () => {
        // Persist id + geometry so the next reboot can fuzzy-match via workArea.
        const next = saveSettings({
          stickDisplayId: d.id,
          stickDisplayWorkArea: d.workArea,
          stickDisplayScaleFactor: d.scaleFactor
        })
        pushState.settings(next)
        repositionWindow()
        popUpAndRetract(1500)
        rebuild()
      }
    }))
  }

  const rebuild = () => {
    const settings = loadSettings()
    const paused = runtime.paused
    const upd = getUpdateStatus()
    const updateItem: Electron.MenuItemConstructorOptions =
      upd.phase === 'ready'
        ? { label: `Restart to update to ${upd.version}`, click: () => quitAndInstallUpdate() }
        : upd.phase === 'downloading'
          ? { label: `Downloading update ${upd.version ?? ''}...`.replace('  ', ' '), enabled: false }
          : upd.phase === 'checking'
            ? { label: 'Checking for updates...', enabled: false }
            : { label: 'Check for updates', click: () => checkForUpdatesNow() }
    tray?.setToolTip(upd.phase === 'ready' ? `HOVR - update ${upd.version} ready` : upd.phase === 'downloading' ? 'HOVR - downloading update' : 'HOVR')
    tray?.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Enabled',
          type: 'checkbox',
          checked: !paused,
          click: (item) => {
            setPaused(!item.checked)
            rebuild()
          }
        },
        { type: 'separator' },
        {
          label: 'Show usage',
          enabled: !paused,
          click: () => {
            setVisible(true)
            pushState.togglePanel()
          }
        },
        {
          label: 'Settings',
          enabled: !paused,
          click: () => {
            setVisible(true)
            pushState.openSettings()
          }
        },
        { label: 'Refresh now', enabled: !paused, click: () => void refreshUsage(true) },
        { type: 'separator' },
        {
          label: 'Dictation',
          type: 'checkbox',
          checked: settings.dictation.enabled,
          click: (item) => {
            pushState.settings(saveSettings({ dictation: { ...loadSettings().dictation, enabled: item.checked } }))
            void applyDictation()
            rebuild()
          }
        },
        {
          label: 'Copy last dictation',
          visible: !!lastDictationText(),
          // Same privacy flags as a paste: no Win+V history unless the user opted in, never cloud synced.
          click: () => void setClipboardText(lastDictationText() ?? '', loadSettings().dictation.keepInHistory).catch(() => undefined)
        },
        {
          label: 'Dictation settings',
          enabled: !paused,
          click: () => {
            setVisible(true)
            pushState.openSettings('dictation')
          }
        },
        { type: 'separator' },
        {
          label: 'Ignore hover in fullscreen apps',
          type: 'checkbox',
          checked: settings.suppressInFullscreen,
          click: (item) => {
            pushState.settings(saveSettings({ suppressInFullscreen: item.checked }))
            rebuild()
          }
        },
        { label: 'Display', submenu: buildDisplaySubmenu() },
        { type: 'separator' },
        updateItem,
        { label: 'Quit HOVR', click: () => app.quit() }
      ])
    )
  }

  tray.on('click', () => {
    if (runtime.paused) return
    setVisible(true)
    pushState.togglePanel()
  })

  // Rebuild right before showing so displays and checkmarks are current.
  tray.on('right-click', () => {
    rebuild()
    tray?.popUpContextMenu()
  })

  screen.on('display-added', rebuild)
  screen.on('display-removed', rebuild)
  screen.on('display-metrics-changed', rebuild)
  registerWindowRepositionListener(rebuild)

  onUpdateStatusChange(rebuild)
  rebuildMenu = rebuild
  rebuild()
  return tray
}

export function rebuildTrayMenu(): void {
  rebuildMenu?.()
}

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({ pt: { x: 0, y: 0 }, visible: true, send: vi.fn(), reads: vi.fn() }))

vi.mock('electron', () => ({
  BrowserWindow: class {
    webContents = { isDestroyed: () => false, send: h.send, setWindowOpenHandler: () => {}, on: () => {} }
    getBounds = () => ({ x: 0, y: 0, width: 1080, height: 760 })
    isDestroyed = () => false
    isVisible = () => h.visible
    setIgnoreMouseEvents() {}
    setAlwaysOnTop() {}
    setFocusable() {}
    isFocused = () => false
    loadFile() {}
    loadURL() {}
    on() {}
    once() {}
  },
  screen: {
    getCursorScreenPoint: () => (h.reads(), { ...h.pt }),
    getPrimaryDisplay: () => ({ id: 1 }),
    getAllDisplays: () => [{ id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }],
    on: () => {}
  },
  shell: {}
}))
vi.mock('../electron/main/config', () => ({ APP_CONFIG: { is: { dev: false } }, runtime: { quitting: false } }))
vi.mock('../electron/store/paths', () => ({ PATHS: { icon: () => '' } }))
vi.mock('../electron/store/settings', () => ({ loadSettings: () => ({}), saveSettings: () => ({}) }))
vi.mock('../electron/main/fullscreen', () => ({ isFullscreenAppActive: () => false, registerFullscreenActiveListener: () => {} }))

import { createWindow, setInteractive, startCursorPoll, stopCursorPoll, stopHeartbeat } from '../electron/main/window'

/** Advance and count what the poll did in that stretch. */
const run = (ms: number) => {
  h.send.mockClear()
  h.reads.mockClear()
  vi.advanceTimersByTime(ms)
  return { reads: h.reads.mock.calls.length, sends: h.send.mock.calls.length }
}

describe('cursor poll', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    h.pt = { x: 540, y: 300 }
    h.visible = true
    createWindow()
    startCursorPoll()
  })
  afterEach(() => {
    setInteractive(false)
    stopCursorPoll()
    stopHeartbeat()
    vi.useRealTimers()
  })

  it('reads a still pointer every 48 ms and repeats it only every fourth read', () => {
    run(1000)
    expect(run(1920)).toEqual({ reads: 40, sends: 10 })
  })

  it('sends a changed position on the very next read and returns to 16 ms', () => {
    run(1000)
    for (let i = 0; i < 4; i++) {
      h.pt.x++
      // one read in this stretch, and it sends
      expect(run(48).sends).toBeGreaterThan(0)
      run(1000)
    }
    h.pt.x++
    run(48)
    expect(run(160)).toEqual({ reads: 10, sends: 1 })
  })

  it('stays at 16 ms while the notch is open, including opening under a still pointer', () => {
    run(1000)
    setInteractive(true)
    run(150)
    expect(run(1600)).toEqual({ reads: 100, sends: 100 })
    setInteractive(false)
    run(16)
    expect(run(1440).reads).toBe(30)
  })

  it('reports a leaving pointer once, then nothing', () => {
    run(1000)
    h.pt.y = 3000
    expect(run(1000).sends).toBe(1)
    expect(h.send.mock.calls[0]?.[1]).toMatchObject({ y: 3000 })
  })

  it('picks up again after being hidden, and after stop/start', () => {
    run(1000)
    h.visible = false
    expect(run(1000).sends).toBe(0)
    h.visible = true
    expect(run(48).sends).toBe(1)
    stopCursorPoll()
    expect(run(1000).reads).toBe(0)
    startCursorPoll()
    expect(run(16).sends).toBe(1)
  })

  it('drops garbage coordinates and carries on', () => {
    h.pt = { x: -100000, y: 5 }
    expect(run(1000).sends).toBe(0)
    h.pt = { x: 540, y: 10 }
    expect(run(48).sends).toBeGreaterThan(0)
  })
})

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sanitize } from '../shared/settingsSanitize'
import { DEFAULT_SETTINGS } from '../shared/types'
import { readSettingsFile, writeSettingsFile } from '../electron/store/settingsFile'

const dirs: string[] = []
const file = (content?: string): string => {
  const d = mkdtempSync(join(tmpdir(), 'hovr-set-'))
  dirs.push(d)
  const p = join(d, 'settings.json')
  if (content !== undefined) writeFileSync(p, content)
  return p
}
afterEach(() => {
  vi.restoreAllMocks()
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
const quiet = (): void => void vi.spyOn(console, 'warn').mockImplementation(() => {})
const backups = (p: string): string[] => readdirSync(join(p, '..')).filter((n) => n.includes('unreadable'))

describe('settings file safety', () => {
  it('a missing file loads defaults and can be saved', () => {
    const p = file()
    const l = readSettingsFile(p)
    expect(l.status).toBe('missing')
    expect(l.saveBlocked).toBe(false)
    const r = writeSettingsFile(p, sanitize(l.settings, { notifications: false }), l)
    expect(r.written).toBe(true)
    expect(JSON.parse(readFileSync(p, 'utf8')).notifications).toBe(false)
  })

  it('invalid JSON is never overwritten and saves are refused', () => {
    quiet()
    const p = file('{ "notifications": false,, }')
    const l = readSettingsFile(p)
    expect(l.status).toBe('invalid-json')
    expect(l.saveBlocked).toBe(true)
    expect(l.settings.notifications).toBe(DEFAULT_SETTINGS.notifications)
    expect(writeSettingsFile(p, l.settings, l)).toEqual({ written: false, reason: 'blocked' })
    expect(readFileSync(p, 'utf8')).toBe('{ "notifications": false,, }')
  })

  it.each(['[1,2]', '"text"', 'null', '42'])('valid JSON that is not an object (%s) is never overwritten', (txt) => {
    quiet()
    const p = file(txt)
    const l = readSettingsFile(p)
    expect(l.status).toBe('not-object')
    expect(writeSettingsFile(p, l.settings, l).written).toBe(false)
    expect(readFileSync(p, 'utf8')).toBe(txt)
  })

  it('an unreadable path blocks saves', () => {
    quiet()
    const p = file()
    mkdirSync(p) // reading a directory as a file fails
    const l = readSettingsFile(p)
    expect(l.status).toBe('unreadable')
    expect(l.saveBlocked).toBe(true)
  })

  it('invalid fields reset one by one, valid siblings stay', () => {
    quiet()
    const p = file(
      JSON.stringify({
        notifications: 'yes',
        reduceMotion: true,
        usageRefreshMinutes: 15,
        dictation: { enabled: true, mode: 'nope', holdThresholdMs: 99999 }
      })
    )
    const l = readSettingsFile(p)
    expect(l.status).toBe('ok')
    expect(l.settings.reduceMotion).toBe(true)
    expect(l.settings.usageRefreshMinutes).toBe(15)
    expect(l.settings.notifications).toBe(DEFAULT_SETTINGS.notifications)
    expect(l.settings.dictation.enabled).toBe(true)
    expect(l.settings.dictation.mode).toBe('hold-or-tap')
    expect(l.settings.dictation.holdThresholdMs).toBe(1000)
    expect(l.invalidFields).toEqual(expect.arrayContaining(['notifications', 'dictation']))
  })

  it('backs up the exact original once before the first save over invalid fields', () => {
    quiet()
    const original = JSON.stringify({ notifications: 'yes', reduceMotion: true })
    const p = file(original)
    const l = readSettingsFile(p)
    const r1 = writeSettingsFile(p, sanitize(l.settings, { reduceMotion: false }), l)
    expect(r1.written).toBe(true)
    expect(r1.backupPath).toBeDefined()
    expect(readFileSync(r1.backupPath as string, 'utf8')).toBe(original)
    const r2 = writeSettingsFile(p, sanitize(l.settings, { reduceMotion: true }), l)
    expect(r2.backupPath).toBeUndefined() // no second backup
    expect(backups(p)).toHaveLength(1)
  })

  it('a clean file needs no backup', () => {
    const p = file(JSON.stringify(DEFAULT_SETTINGS))
    const l = readSettingsFile(p)
    expect(l.invalidFields).toEqual([])
    const r = writeSettingsFile(p, l.settings, l)
    expect(r.backupPath).toBeUndefined()
    expect(backups(p)).toHaveLength(0)
  })

  it('leaves no temp file behind', () => {
    const p = file()
    const l = readSettingsFile(p)
    writeSettingsFile(p, l.settings, l)
    expect(existsSync(`${p}.tmp`)).toBe(false)
  })
})

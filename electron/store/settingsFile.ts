/**
 * Safe settings file handling (Electron-free, unit-tested).
 *
 * - Unknown keys are ignored; an invalid field falls back to its default while valid siblings stay.
 * - A file that is not valid JSON, not a JSON object, or unreadable is NEVER overwritten: the app runs on
 *   defaults in memory and every save is refused until it is restarted with a good file.
 * - When fields were invalid, the exact original is backed up once (settings.json.unreadable-<sha256>)
 *   before the first save replaces it. If the backup fails, the save fails and the original stays.
 * - Writes go to a temp file and are renamed into place.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { sanitize } from '../../shared/settingsSanitize'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/types'

export type LoadStatus = 'ok' | 'missing' | 'invalid-json' | 'not-object' | 'unreadable'

export interface LoadedSettings {
  settings: Settings
  status: LoadStatus
  /** Known keys present in the file whose value was invalid or changed by validation. */
  invalidFields: string[]
  /** True when a save would destroy something we could not read. */
  saveBlocked: boolean
  /** Raw bytes of the file as read, for the one-time backup. */
  raw: Buffer | null
  /** The one-time backup has been taken (or was not needed). */
  backedUp: boolean
}

export function readSettingsFile(path: string): LoadedSettings {
  const base = (status: LoadStatus, blocked: boolean): LoadedSettings => ({
    settings: sanitize({ ...DEFAULT_SETTINGS }, {}),
    status,
    invalidFields: [],
    saveBlocked: blocked,
    raw: null,
    backedUp: true
  })
  if (!existsSync(path)) return base('missing', false)
  let raw: Buffer
  try {
    raw = readFileSync(path)
  } catch (e) {
    console.warn(`[settings] cannot read ${path}: ${(e as Error).message}; running on defaults, saves disabled`)
    return base('unreadable', true)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch (e) {
    console.warn(`[settings] ${path} is not valid JSON (${(e as Error).message}); running on defaults, saves disabled`)
    return base('invalid-json', true)
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    console.warn(`[settings] ${path} is not a JSON object; running on defaults, saves disabled`)
    return base('not-object', true)
  }
  const file = parsed as Record<string, unknown>
  const settings = sanitize({ ...DEFAULT_SETTINGS }, file as Partial<Record<keyof Settings, unknown>>)
  const invalidFields: string[] = []
  for (const key of Object.keys(settings) as Array<keyof Settings>) {
    if (!(key in file)) continue
    if (JSON.stringify(file[key]) !== JSON.stringify(settings[key])) invalidFields.push(key)
  }
  if (invalidFields.length > 0) {
    console.warn(`[settings] invalid fields reset to defaults: ${invalidFields.join(', ')}`)
  }
  return { settings, status: 'ok', invalidFields, saveBlocked: false, raw, backedUp: invalidFields.length === 0 }
}

export interface SaveResult {
  written: boolean
  reason?: 'blocked' | 'backup-failed' | 'write-failed'
  backupPath?: string
}

export function writeSettingsFile(path: string, next: Settings, loaded: LoadedSettings): SaveResult {
  if (loaded.saveBlocked) return { written: false, reason: 'blocked' }
  let backupPath: string | undefined
  if (!loaded.backedUp && loaded.raw) {
    const hash = createHash('sha256').update(loaded.raw).digest('hex').slice(0, 16)
    backupPath = `${path}.unreadable-${hash}`
    try {
      // The same bytes are backed up only once.
      if (!existsSync(backupPath)) writeFileSync(backupPath, loaded.raw, { flag: 'wx' })
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') {
        console.warn(`[settings] backup failed, not saving: ${(e as Error).message}`)
        return { written: false, reason: 'backup-failed' }
      }
    }
    loaded.backedUp = true
  }
  try {
    const tmp = `${path}.tmp`
    writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8')
    renameSync(tmp, path)
    return { written: true, backupPath }
  } catch (e) {
    console.warn(`[settings] write failed: ${(e as Error).message}`)
    return { written: false, reason: 'write-failed' }
  }
}

/**
 * Settings persistence.
 *
 * Settings are small (a single object) so a plain JSON file is plenty. The safety rules (never overwrite a
 * file we could not read, back up invalid fields once, atomic writes) live in settingsFile.ts.
 */
import { sanitize } from '../../shared/settingsSanitize'
import type { Settings } from '../../shared/types'
import { PATHS } from './paths'
import { readSettingsFile, writeSettingsFile, type LoadedSettings } from './settingsFile'

let loaded: LoadedSettings | null = null
let cache: Settings | null = null

function ensure(): LoadedSettings {
  if (!loaded) {
    loaded = readSettingsFile(PATHS.settingsFile())
    cache = loaded.settings
  }
  return loaded
}

export function loadSettings(): Settings {
  ensure()
  return cache as Settings
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const state = ensure()
  const next = sanitize(cache as Settings, patch)
  cache = next
  writeSettingsFile(PATHS.settingsFile(), next, state)
  return next
}

/** Why settings could not be loaded, for a one-time notice. 'ok' and 'missing' need none. */
export function settingsLoadProblem(): { status: LoadedSettings['status']; saveBlocked: boolean } {
  const s = ensure()
  return { status: s.status, saveBlocked: s.saveBlocked }
}

export function resetSettingsCache(): void {
  loaded = null
  cache = null
}

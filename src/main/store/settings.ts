import { DEFAULT_SETTINGS, type Settings } from '../../shared/types'
import { settingsSchema } from '../../shared/schemas'
import { getDb } from './db'

const SETTINGS_KEY = 'settings'

export function getSettings(): Settings {
  const row = getDb()
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get(SETTINGS_KEY) as { value: string } | undefined

  if (!row) return { ...DEFAULT_SETTINGS }

  try {
    const parsed = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...JSON.parse(row.value) })
    return parsed.success ? parsed.data : { ...DEFAULT_SETTINGS }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function setSettings(input: unknown): Settings {
  const settings = settingsSchema.parse(input)
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    .run(SETTINGS_KEY, JSON.stringify(settings))

  return settings
}

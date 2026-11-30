import type { DatabaseSync } from 'node:sqlite'

export interface Migration {
  version: number
  name: string
  up: string
}

export interface MigrationResult {
  from: number
  to: number
}

export function runMigrations(db: DatabaseSync, migrations: Migration[]): MigrationResult {
  const versionRow = db.prepare('PRAGMA user_version').get() as
    | { user_version: number }
    | undefined
  const current = Number(versionRow?.user_version ?? 0)

  const pending = migrations
    .filter((migration) => migration.version > current)
    .sort((a, b) => a.version - b.version)

  for (const migration of pending) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(migration.up)
      db.exec(`PRAGMA user_version = ${migration.version}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  const to = pending.length > 0 ? pending[pending.length - 1].version : current
  return { from: current, to }
}

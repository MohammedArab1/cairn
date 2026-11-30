import type Database from 'better-sqlite3'

export interface Migration {
  version: number
  name: string
  up: string
}

export interface MigrationResult {
  from: number
  to: number
}

export function runMigrations(db: Database.Database, migrations: Migration[]): MigrationResult {
  const current = Number(db.pragma('user_version', { simple: true }))
  const pending = migrations
    .filter((migration) => migration.version > current)
    .sort((a, b) => a.version - b.version)

  for (const migration of pending) {
    const apply = db.transaction(() => {
      db.exec(migration.up)
      db.pragma(`user_version = ${migration.version}`)
    })
    apply()
  }

  const to = pending.length > 0 ? pending[pending.length - 1].version : current
  return { from: current, to }
}

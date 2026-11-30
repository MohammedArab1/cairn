import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'fs'
import { dirname } from 'path'
import { migrations } from './migrations'
import { runMigrations } from './migrate'

export type Db = DatabaseSync

export function openDatabaseAt(filePath: string): Db {
  if (filePath !== ':memory:') {
    mkdirSync(dirname(filePath), { recursive: true })
  }

  const db = new DatabaseSync(filePath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 5000')

  runMigrations(db, migrations)
  seedProfile(db)

  return db
}

export function seedProfile(db: Db): void {
  const now = new Date().toISOString()
  db.prepare(
    `INSERT OR IGNORE INTO profile (id, preferences, goals, background, updated_at)
     VALUES (1, '{}', '[]', '[]', ?)`
  ).run(now)
}

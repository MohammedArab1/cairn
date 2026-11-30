import Database from 'better-sqlite3'
import { app } from 'electron'
import { mkdirSync } from 'fs'
import { join } from 'path'
import { migrations } from './migrations'
import { runMigrations } from './migrate'

export type Db = Database.Database

let db: Db | null = null
let databasePath = ''

export function getDataDir(): string {
  return join(app.getPath('userData'), 'data')
}

export function getDbPath(): string {
  return databasePath
}

export function openDatabase(): Db {
  if (db) return db

  const dataDir = getDataDir()
  mkdirSync(dataDir, { recursive: true })

  databasePath = join(dataDir, 'knowledge.db')
  db = new Database(databasePath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')

  runMigrations(db, migrations)
  seedProfile(db)

  return db
}

export function getDb(): Db {
  if (!db) throw new Error('Database is not open')
  return db
}

export function closeDatabase(): void {
  if (!db) return
  db.close()
  db = null
}

export function dbInfo(): { path: string; version: number; tables: number } {
  const database = getDb()
  const version = Number(database.pragma('user_version', { simple: true }))
  const row = database
    .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .get() as { count: number }

  return { path: databasePath, version, tables: row.count }
}

function seedProfile(database: Db): void {
  const now = new Date().toISOString()
  database
    .prepare(
      `INSERT OR IGNORE INTO profile (id, preferences, goals, background, updated_at)
       VALUES (1, '{}', '[]', '[]', ?)`
    )
    .run(now)
}

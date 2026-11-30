import { app } from 'electron'
import { join } from 'path'
import type { Db } from './sqlite'
import { openDatabaseAt } from './sqlite'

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

  databasePath = join(getDataDir(), 'knowledge.db')
  db = openDatabaseAt(databasePath)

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

  const versionRow = database.prepare('PRAGMA user_version').get() as
    | { user_version: number }
    | undefined
  const version = Number(versionRow?.user_version ?? 0)

  const tableRow = database
    .prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    )
    .get() as { count: number }

  return { path: databasePath, version, tables: tableCount(tableRow) }
}

function tableCount(row: unknown): number {
  if (typeof row === 'object' && row !== null && 'count' in row) {
    return Number((row as { count: number }).count)
  }
  return 0
}

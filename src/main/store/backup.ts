import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'fs'
import { dirname, join } from 'path'
import type { Db } from './sqlite'

export function isValidBackup(path: string): boolean {
  let check: DatabaseSync | null = null

  try {
    check = new DatabaseSync(path, { readOnly: true })
    const version = check.prepare('PRAGMA user_version').get() as {
      user_version: number
    }
    const table = check
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'nodes'")
      .get()

    return Boolean(table) && Number(version.user_version) >= 1
  } catch {
    return false
  } finally {
    check?.close()
  }
}

export function backupDatabase(db: Db, targetPath: string): string {
  mkdirSync(dirname(targetPath), { recursive: true })
  const escaped = targetPath.replace(/'/g, "''")
  db.exec(`VACUUM INTO '${escaped}'`)
  return targetPath
}

export function backupToDirectory(db: Db, directory: string, label = 'knowledge'): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return backupDatabase(db, join(directory, `${label}-${stamp}.db`))
}

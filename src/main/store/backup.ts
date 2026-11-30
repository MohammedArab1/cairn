import { mkdirSync } from 'fs'
import { dirname, join } from 'path'
import type { Db } from './sqlite'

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

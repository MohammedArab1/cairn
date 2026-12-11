import { writeFileSync } from 'fs'
import { join } from 'path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { backupDatabase, isValidBackup } from '../src/main/store/backup'
import { getNode, listNodes } from '../src/main/store/nodes'
import { runMigrations } from '../src/main/store/migrate'
import { migrations } from '../src/main/store/migrations'
import { openDatabaseAt } from '../src/main/store/sqlite'
import { tempDir, testDb } from './helpers'

describe('migrations', () => {
  it('creates schema version 6 with fourteen tables', () => {
    const db = testDb()
    const version = db.prepare('PRAGMA user_version').get() as { user_version: number }
    const tables = db
      .prepare(
        "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
      )
      .get() as { count: number }

    expect(version.user_version).toBe(6)
    expect(tables.count).toBe(14)
  })

  it('is idempotent', () => {
    const db = testDb()
    const result = runMigrations(db, migrations)
    expect(result.from).toBe(6)
    expect(result.to).toBe(6)
    expect(listNodes(db)).toHaveLength(0)
  })

  it('adds the topic brief column', () => {
    const db = testDb()
    const columns = db.prepare('PRAGMA table_info(topics)').all() as Array<{ name: string }>
    expect(columns.map((column) => column.name)).toContain('brief')
  })

  it('adds the metric rating note column', () => {
    const db = testDb()
    const columns = db.prepare('PRAGMA table_info(metrics)').all() as Array<{ name: string }>
    expect(columns.map((column) => column.name)).toContain('rating_note')
  })

  it('seeds a profile row', () => {
    const db = testDb()
    const row = db.prepare('SELECT COUNT(*) AS count FROM profile').get() as { count: number }
    expect(row.count).toBe(1)
  })
})

describe('backup', () => {
  it('restores a complete copy with VACUUM INTO', () => {
    const db = testDb()
    db.prepare(
      `INSERT INTO nodes (id, label, topic_slug, domain, aliases, created_by, created_at,
        archived_at, last_tested_at, next_review_at, interval_days, ease, last_result)
       VALUES ('backup.node', 'Can survive a backup', 'test', NULL, '[]', 'user', ?, NULL, NULL, NULL, 0, 2.5, NULL)`
    ).run(new Date().toISOString())

    const target = join(tempDir('cairn-backup-'), 'copy.db')
    backupDatabase(db, target)

    const copy = new DatabaseSync(target)
    const row = copy.prepare("SELECT label FROM nodes WHERE id = 'backup.node'").get() as {
      label: string
    }
    expect(row.label).toBe('Can survive a backup')
    copy.close()
  })

  it('validates a Cairn backup and rejects a foreign file', () => {
    const db = testDb()
    const target = join(tempDir('cairn-valid-'), 'copy.db')
    backupDatabase(db, target)

    expect(isValidBackup(target)).toBe(true)

    const bad = join(tempDir('cairn-bad-'), 'bad.db')
    writeFileSync(bad, 'this is not a database')
    expect(isValidBackup(bad)).toBe(false)
  })

  it('can reopen a backup through the normal migration path', () => {
    const db = testDb()
    db.prepare(
      `INSERT INTO nodes (id, label, topic_slug, domain, aliases, created_by, created_at,
        archived_at, last_tested_at, next_review_at, interval_days, ease, last_result)
       VALUES ('backup.reopen', 'Can reopen', 'test', NULL, '[]', 'user', ?, NULL, NULL, NULL, 0, 2.5, NULL)`
    ).run(new Date().toISOString())

    const target = join(tempDir('cairn-reopen-'), 'copy.db')
    backupDatabase(db, target)

    const reopened = openDatabaseAt(target)
    expect(getNode(reopened, 'backup.reopen')?.label).toBe('Can reopen')
  })
})

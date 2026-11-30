import { app, dialog, shell } from 'electron'
import { copyFileSync, existsSync, mkdirSync, rmSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { DataActionResult } from '../shared/types'
import { ensurePrompts } from './prompts'
import { backupToDirectory, isValidBackup } from './store/backup'
import { closeDatabase, getDataDir, getDb, openDatabase } from './store/db'
import { exportSnapshot, metricsCsv } from './store/export'
import { listMetrics } from './store/metrics'

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function scheduleRelaunch(): void {
  setTimeout(() => {
    app.relaunch()
    app.exit(0)
  }, 500)
}

export function exportData(): DataActionResult {
  try {
    const directory = join(getDataDir(), 'exports', stamp())
    exportSnapshot(getDb(), directory, new Date())
    void shell.openPath(directory)
    return { ok: true, path: directory }
  } catch (error) {
    return { ok: false, error: message(error) }
  }
}

export function exportProgressData(): DataActionResult {
  try {
    const directory = join(getDataDir(), 'exports', `progress-${stamp()}`)
    mkdirSync(directory, { recursive: true })
    const path = join(directory, 'metrics.csv')
    writeFileSync(path, metricsCsv(listMetrics(getDb())))
    void shell.openPath(directory)
    return { ok: true, path }
  } catch (error) {
    return { ok: false, error: message(error) }
  }
}

export function backupData(): DataActionResult {
  try {
    const path = backupToDirectory(getDb(), join(getDataDir(), 'backups'))
    shell.showItemInFolder(path)
    return { ok: true, path }
  } catch (error) {
    return { ok: false, error: message(error) }
  }
}

export async function restoreData(): Promise<DataActionResult> {
  const selection = await dialog.showOpenDialog({
    title: 'Restore a Cairn backup',
    properties: ['openFile'],
    filters: [{ name: 'Cairn database backup', extensions: ['db'] }]
  })

  if (selection.canceled || selection.filePaths.length === 0) {
    return { ok: false, error: 'No backup selected.' }
  }

  const source = selection.filePaths[0]
  const dataDir = getDataDir()
  const target = join(dataDir, 'knowledge.db')

  if (source === target) {
    return { ok: false, error: 'Choose a backup file, not the live database.' }
  }

  if (!isValidBackup(source)) {
    return { ok: false, error: 'That file is not a Cairn backup.' }
  }

  closeDatabase()
  const safety = join(dataDir, `knowledge.before-restore-${stamp()}.db`)

  try {
    if (existsSync(target)) copyFileSync(target, safety)
    copyFileSync(source, target)

    for (const suffix of ['-wal', '-shm']) {
      try {
        unlinkSync(`${target}${suffix}`)
      } catch {
        // The sidecar may not exist.
      }
    }

    openDatabase()
  } catch (error) {
    try {
      if (existsSync(safety)) copyFileSync(safety, target)
      openDatabase()
    } catch {
      // The original database is already gone; surface the first error.
    }
    return { ok: false, error: message(error) }
  }

  scheduleRelaunch()
  return { ok: true, path: safety }
}

export function resetData(): DataActionResult {
  try {
    closeDatabase()
    const dataDir = getDataDir()

    for (const name of ['knowledge.db', 'knowledge.db-wal', 'knowledge.db-shm']) {
      try {
        unlinkSync(join(dataDir, name))
      } catch {
        // The file may not exist.
      }
    }

    rmSync(join(dataDir, 'prompts'), { recursive: true, force: true })
    openDatabase()
    ensurePrompts()
    scheduleRelaunch()
    return { ok: true }
  } catch (error) {
    try {
      openDatabase()
    } catch {
      // Leave the process to show the error below.
    }
    return { ok: false, error: message(error) }
  }
}

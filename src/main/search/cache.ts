import type { SearchSource } from '../../shared/learning'
import type { Db } from '../store/sqlite'

const TTL_MS = 24 * 60 * 60 * 1000

interface CacheRow {
  payload: string
  fetched_at: string
}

export function getCachedSource(db: Db, key: string): SearchSource[] | null {
  const row = db
    .prepare('SELECT payload, fetched_at FROM search_cache WHERE key = ?')
    .get(key) as CacheRow | undefined

  if (!row) return null

  const fetchedAt = Date.parse(row.fetched_at)
  if (!Number.isFinite(fetchedAt) || Date.now() - fetchedAt > TTL_MS) {
    db.prepare('DELETE FROM search_cache WHERE key = ?').run(key)
    return null
  }

  try {
    const parsed = JSON.parse(row.payload) as unknown
    return Array.isArray(parsed) ? (parsed as SearchSource[]) : null
  } catch {
    return null
  }
}

export function setCachedSource(db: Db, key: string, sources: SearchSource[]): void {
  db.prepare(
    `INSERT INTO search_cache (key, payload, fetched_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`
  ).run(key, JSON.stringify(sources), new Date().toISOString())
}

export function clearExpiredSearchCache(db: Db): void {
  const cutoff = new Date(Date.now() - TTL_MS).toISOString()
  db.prepare('DELETE FROM search_cache WHERE fetched_at < ?').run(cutoff)
}

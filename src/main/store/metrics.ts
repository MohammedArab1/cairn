import type { Db } from './sqlite'
import type { EvidenceResult, Metric, NewMetric } from './types'

interface MetricRow {
  id: number
  topic_slug: string | null
  step_id: string | null
  created_at: string
  first_attempt: EvidenceResult | null
  seconds: number | null
  rating: number | null
  rating_note: string | null
  note: string | null
  tokens_in: number | null
  tokens_out: number | null
}

function mapMetric(row: unknown): Metric {
  const item = row as MetricRow
  return {
    id: Number(item.id),
    topicSlug: item.topic_slug,
    stepId: item.step_id,
    createdAt: item.created_at,
    firstAttempt: item.first_attempt,
    seconds: item.seconds === null ? null : Number(item.seconds),
    rating: item.rating === null ? null : Number(item.rating),
    ratingNote: item.rating_note,
    note: item.note,
    tokensIn: item.tokens_in === null ? null : Number(item.tokens_in),
    tokensOut: item.tokens_out === null ? null : Number(item.tokens_out)
  }
}

export function recordMetric(db: Db, input: NewMetric): Metric {
  const createdAt = input.createdAt ?? new Date().toISOString()

  const inserted = db
    .prepare(
      `INSERT INTO metrics (
         topic_slug, step_id, created_at, first_attempt, seconds, rating, note, tokens_in, tokens_out
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.topicSlug ?? null,
      input.stepId ?? null,
      createdAt,
      input.firstAttempt ?? null,
      input.seconds ?? null,
      input.rating ?? null,
      input.note ?? null,
      input.tokensIn ?? null,
      input.tokensOut ?? null
    )

  const row = db.prepare('SELECT * FROM metrics WHERE id = ?').get(Number(inserted.lastInsertRowid))
  return mapMetric(row)
}

export function listMetrics(db: Db, topicSlug?: string): Metric[] {
  const rows = topicSlug
    ? db.prepare('SELECT * FROM metrics WHERE topic_slug = ? ORDER BY created_at ASC').all(topicSlug)
    : db.prepare('SELECT * FROM metrics ORDER BY created_at ASC').all()
  return rows.map(mapMetric)
}

export function firstAttemptPassRate(db: Db, topicSlug?: string): number | null {
  const row = topicSlug
    ? (db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN first_attempt = 'pass' THEN 1 ELSE 0 END) AS passed
           FROM metrics WHERE topic_slug = ? AND first_attempt IS NOT NULL`
        )
        .get(topicSlug) as { total: number; passed: number | null })
    : (db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN first_attempt = 'pass' THEN 1 ELSE 0 END) AS passed
           FROM metrics WHERE first_attempt IS NOT NULL`
        )
        .get() as { total: number; passed: number | null })

  const total = Number(row.total)
  if (total === 0) return null

  return Number(row.passed ?? 0) / total
}

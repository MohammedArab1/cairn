import type {
  ProgressOverview,
  RatingEntry,
  TopicProgress
} from '../../shared/learning'
import type { Db } from './sqlite'
import { listTopics } from './topics'

export function progressOverview(db: Db): ProgressOverview {
  const topics: TopicProgress[] = listTopics(db)
    .filter((topic) => topic.status !== 'background')
    .map((topic) => {
    const sessions = db
      .prepare('SELECT COUNT(*) AS count FROM sessions WHERE topic_slug = ?')
      .get(topic.slug) as { count: number }

    const attempts = db
      .prepare(
        `SELECT COUNT(*) AS count,
                SUM(CASE WHEN first_attempt = 'pass' THEN 1 ELSE 0 END) AS passes
         FROM metrics WHERE topic_slug = ? AND first_attempt IS NOT NULL`
      )
      .get(topic.slug) as { count: number; passes: number | null }

    const ratings = db
      .prepare(
        `SELECT COUNT(*) AS count, AVG(rating) AS average
         FROM metrics WHERE topic_slug = ? AND rating IS NOT NULL`
      )
      .get(topic.slug) as { count: number; average: number | null }

    const attemptCount = Number(attempts.count)
    const firstPasses = Number(attempts.passes ?? 0)

    return {
      slug: topic.slug,
      title: topic.title,
      sessions: Number(sessions.count),
      attempts: attemptCount,
      firstPasses,
      passRate: attemptCount > 0 ? firstPasses / attemptCount : null,
      ratingCount: Number(ratings.count),
      averageRating: ratings.average === null ? null : Number(ratings.average)
    }
  })

  const totalSessions = topics.reduce((sum, topic) => sum + topic.sessions, 0)
  const totalAttempts = topics.reduce((sum, topic) => sum + topic.attempts, 0)
  const totalFirstPasses = topics.reduce((sum, topic) => sum + topic.firstPasses, 0)

  const overall = db
    .prepare(
      'SELECT COUNT(*) AS count, AVG(rating) AS average FROM metrics WHERE rating IS NOT NULL'
    )
    .get() as { count: number; average: number | null }

  const recentRows = db
    .prepare(
      `SELECT m.id, m.topic_slug, m.rating, m.rating_note, m.created_at,
              t.title AS topic_title
       FROM metrics m
       LEFT JOIN topics t ON t.slug = m.topic_slug
       WHERE m.rating IS NOT NULL
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT 10`
    )
    .all() as Array<{
    id: number
    topic_slug: string | null
    rating: number
    rating_note: string | null
    created_at: string
    topic_title: string | null
  }>

  const recentRatings: RatingEntry[] = recentRows.map((row) => ({
    metricId: Number(row.id),
    topicSlug: row.topic_slug,
    topicTitle: row.topic_title ?? row.topic_slug ?? 'Unknown topic',
    rating: Number(row.rating),
    note: row.rating_note,
    createdAt: row.created_at
  }))

  return {
    topics,
    totalSessions,
    totalAttempts,
    totalFirstPasses,
    overallPassRate: totalAttempts > 0 ? totalFirstPasses / totalAttempts : null,
    ratingCount: Number(overall.count),
    averageRating: overall.average === null ? null : Number(overall.average),
    recentRatings
  }
}

export function rateMetric(
  db: Db,
  metricId: number,
  rating: number,
  note: string
): void {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Rating must be between 1 and 5.')
  }

  const trimmed = note.trim().slice(0, 500)
  const result = db
    .prepare('UPDATE metrics SET rating = ?, rating_note = ? WHERE id = ?')
    .run(rating, trimmed || null, metricId)

  if (Number(result.changes) === 0) {
    throw new Error('Metric not found.')
  }
}

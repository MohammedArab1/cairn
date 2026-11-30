import { describe, expect, it } from 'vitest'
import { metricsCsv } from '../src/main/store/export'
import { listMetrics, recordMetric } from '../src/main/store/metrics'
import { progressOverview, rateMetric } from '../src/main/store/progress'
import { createSession } from '../src/main/store/sessions'
import { createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const T = NOW.toISOString()

function setup(db: ReturnType<typeof testDb>): void {
  createTopic(db, { slug: 'progress-a', title: 'Progress A', createdAt: T })
  createTopic(db, {
    slug: 'progress-b',
    title: 'Progress B',
    createdAt: '2026-11-30T12:00:00.001Z'
  })
  createSession(db, {
    id: 'session-a',
    topicSlug: 'progress-a',
    opencodeSession: 'op-a',
    startedAt: T
  })
  createSession(db, {
    id: 'session-b',
    topicSlug: 'progress-b',
    opencodeSession: 'op-b',
    startedAt: T
  })
}

describe('progress overview', () => {
  it('computes per-topic first-try rates, sessions, and ratings', () => {
    const db = testDb()
    setup(db)

    const pass = recordMetric(db, {
      topicSlug: 'progress-a',
      stepId: 'a1',
      firstAttempt: 'pass',
      createdAt: T
    })
    rateMetric(db, pass.id, 5, 'Better than a plain chat')

    recordMetric(db, {
      topicSlug: 'progress-a',
      stepId: 'a2',
      firstAttempt: 'fail',
      createdAt: T
    })
    recordMetric(db, {
      topicSlug: 'progress-a',
      stepId: 'a2',
      firstAttempt: null,
      createdAt: T
    })
    recordMetric(db, {
      topicSlug: 'progress-b',
      stepId: 'b1',
      firstAttempt: 'pass',
      createdAt: T
    })

    const overview = progressOverview(db)
    const bySlug = new Map(overview.topics.map((topic) => [topic.slug, topic]))

    expect(bySlug.get('progress-a')).toMatchObject({
      sessions: 1,
      attempts: 2,
      firstPasses: 1,
      passRate: 0.5,
      ratingCount: 1,
      averageRating: 5
    })
    expect(bySlug.get('progress-b')).toMatchObject({
      sessions: 1,
      attempts: 1,
      firstPasses: 1,
      passRate: 1,
      ratingCount: 0,
      averageRating: null
    })

    expect(overview.totalSessions).toBe(2)
    expect(overview.totalAttempts).toBe(3)
    expect(overview.totalFirstPasses).toBe(2)
    expect(overview.overallPassRate).toBeCloseTo(2 / 3, 6)
    expect(overview.ratingCount).toBe(1)
    expect(overview.averageRating).toBe(5)

    expect(overview.recentRatings).toHaveLength(1)
    expect(overview.recentRatings[0]).toMatchObject({
      topicTitle: 'Progress A',
      rating: 5,
      note: 'Better than a plain chat'
    })
  })

  it('updates a rating and rejects an invalid one', () => {
    const db = testDb()
    setup(db)
    const metric = recordMetric(db, {
      topicSlug: 'progress-a',
      stepId: 'a1',
      firstAttempt: 'pass',
      createdAt: T
    })

    expect(() => rateMetric(db, metric.id, 6, '')).toThrow(/between 1 and 5/)
    expect(() => rateMetric(db, 9999, 4, '')).toThrow(/not found/)

    rateMetric(db, metric.id, 4, 'Second look')
    expect(progressOverview(db).averageRating).toBe(4)
    expect(progressOverview(db).recentRatings[0]?.note).toBe('Second look')
  })

  it('exports metrics as CSV with the rating note', () => {
    const db = testDb()
    setup(db)
    const metric = recordMetric(db, {
      topicSlug: 'progress-a',
      stepId: 'a1',
      firstAttempt: 'pass',
      note: 'Grade feedback',
      createdAt: T
    })
    rateMetric(db, metric.id, 5, 'Better than a plain chat, with a comma')

    const csv = metricsCsv(listMetrics(db))
    expect(csv.split('\n')[0]).toContain('ratingNote')
    expect(csv).toContain('"Better than a plain chat, with a comma"')
    expect(csv).toContain('Grade feedback')
  })
})

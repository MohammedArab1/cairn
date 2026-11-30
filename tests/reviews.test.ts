import { describe, expect, it } from 'vitest'
import { addEvidence, addNodes, getNode } from '../src/main/store/nodes'
import { countDueReviews, listDueReviews, recordReview } from '../src/main/store/reviews'
import type { Db } from '../src/main/store/sqlite'
import { createSteps, createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const DAY = 24 * 60 * 60 * 1000
const T = NOW.toISOString()

function setup(db: Db): void {
  createTopic(db, { slug: 'review-topic', title: 'Review topic', createdAt: T })
  addNodes(db, [
    {
      id: 'review.a',
      label: 'Can explain A',
      topicSlug: 'review-topic',
      createdAt: T
    }
  ])
  createSteps(db, [
    {
      id: 'review-s1',
      topicSlug: 'review-topic',
      position: 0,
      title: 'A step',
      capabilityId: 'review.a',
      testKind: 'free-response',
      testPrompt: 'Explain A from memory.',
      rubric: ['Core idea', 'One example']
    }
  ])
  addEvidence(db, {
    nodeId: 'review.a',
    kind: 'lesson',
    result: 'pass',
    createdAt: T
  })
}

describe('review queue', () => {
  it('schedules the first review one day after a lesson pass', () => {
    const db = testDb()
    setup(db)

    const node = getNode(db, 'review.a')
    expect(node?.intervalDays).toBe(1)
    expect(node?.nextReviewAt).toBe(new Date(NOW.getTime() + DAY).toISOString())
    expect(countDueReviews(db, NOW)).toBe(0)
  })

  it('lists due items with the stored question and overdue days', () => {
    const db = testDb()
    setup(db)

    const due = listDueReviews(db, new Date(NOW.getTime() + 3 * DAY))

    expect(due.count).toBe(1)
    expect(due.items[0]).toMatchObject({
      nodeId: 'review.a',
      topicTitle: 'Review topic',
      question: 'Explain A from memory.',
      overdueDays: 2
    })
    expect(due.items[0]?.rubric).toEqual(['Core idea', 'One example'])
  })

  it('falls back to a generic question when a node has no step', () => {
    const db = testDb()
    setup(db)
    addNodes(db, [
      {
        id: 'review.b',
        label: 'Can explain B',
        topicSlug: 'review-topic',
        createdAt: T
      }
    ])
    addEvidence(db, {
      nodeId: 'review.b',
      kind: 'lesson',
      result: 'pass',
      createdAt: T
    })

    const due = listDueReviews(db, new Date(NOW.getTime() + 2 * DAY))
    const item = due.items.find((entry) => entry.nodeId === 'review.b')

    expect(item?.question).toContain('Can explain B')
    expect(item?.rubric.length).toBeGreaterThan(0)
  })
})

describe('review grading and rescheduling', () => {
  it('multiplies the interval and raises ease after a pass', () => {
    const db = testDb()
    setup(db)
    const reviewTime = new Date(NOW.getTime() + DAY + 60 * 60 * 1000)

    const updated = recordReview(db, {
      nodeId: 'review.a',
      result: 'pass',
      note: 'Recalled from memory',
      createdAt: reviewTime.toISOString()
    })

    expect(updated.intervalDays).toBe(3)
    expect(updated.ease).toBeCloseTo(2.7, 6)
    expect(updated.nextReviewAt).toBe(
      new Date(reviewTime.getTime() + 3 * DAY).toISOString()
    )
    expect(countDueReviews(db, reviewTime)).toBe(0)
    expect(countDueReviews(db, new Date(reviewTime.getTime() + 4 * DAY))).toBe(1)
  })

  it('resets the interval after a failed review', () => {
    const db = testDb()
    setup(db)
    const reviewTime = new Date(NOW.getTime() + DAY + 60 * 60 * 1000)

    const updated = recordReview(db, {
      nodeId: 'review.a',
      result: 'fail',
      note: 'Could not recall',
      createdAt: reviewTime.toISOString()
    })

    expect(updated.intervalDays).toBe(1)
    expect(updated.ease).toBeCloseTo(2.4, 6)
    expect(updated.nextReviewAt).toBe(
      new Date(reviewTime.getTime() + DAY).toISOString()
    )
  })

  it('records review evidence separately from lesson evidence', () => {
    const db = testDb()
    setup(db)
    recordReview(db, {
      nodeId: 'review.a',
      result: 'pass',
      createdAt: new Date(NOW.getTime() + DAY).toISOString()
    })

    const lesson = db
      .prepare("SELECT COUNT(*) AS count FROM evidence WHERE node_id = 'review.a' AND kind = 'lesson'")
      .get() as { count: number }
    const review = db
      .prepare("SELECT COUNT(*) AS count FROM evidence WHERE node_id = 'review.a' AND kind = 'review'")
      .get() as { count: number }

    expect(Number(lesson.count)).toBe(1)
    expect(Number(review.count)).toBe(1)
  })
})

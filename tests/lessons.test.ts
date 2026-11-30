import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  applyWriteback,
  getLessonWorkspace,
  listTopicSummaries,
  openLessonSession,
  recordLessonGrade
} from '../src/main/store/lessons'
import { addNodes } from '../src/main/store/nodes'
import { getProfile } from '../src/main/store/profile'
import { appendMessage } from '../src/main/store/sessions'
import { openDatabaseAt } from '../src/main/store/sqlite'
import { createSteps, createTopic, getStep } from '../src/main/store/topics'
import { NOW, tempDir, testDb } from './helpers'

const T = NOW.toISOString()

function setup(db: ReturnType<typeof testDb>): void {
  createTopic(db, { slug: 'topic', title: 'Topic', createdAt: T })
  addNodes(db, [
    { id: 'topic.a', label: 'Capability A', topicSlug: 'topic', createdAt: T },
    { id: 'topic.b', label: 'Capability B', topicSlug: 'topic', createdAt: T }
  ])
  createSteps(db, [
    {
      id: 'topic-s1',
      topicSlug: 'topic',
      position: 0,
      title: 'First step',
      capabilityId: 'topic.a'
    },
    {
      id: 'topic-s2',
      topicSlug: 'topic',
      position: 1,
      title: 'Second step',
      capabilityId: 'topic.b'
    }
  ])
}

describe('lesson workspace', () => {
  it('lists topics with progress and the active step', () => {
    const db = testDb()
    setup(db)

    const summaries = listTopicSummaries(db)
    expect(summaries).toHaveLength(1)
    expect(summaries[0]).toMatchObject({
      slug: 'topic',
      stepCount: 2,
      passedCount: 0,
      activeStepId: 'topic-s1'
    })

    const workspace = getLessonWorkspace(db, 'topic')
    expect(workspace?.steps).toHaveLength(2)
    expect(workspace?.activeStepId).toBe('topic-s1')
    expect(workspace?.progress).toEqual({ passed: 0, total: 2 })
    expect(getLessonWorkspace(db, 'missing')).toBeNull()
  })
})

describe('lesson sessions', () => {
  it('reuses the open session for a step', () => {
    const db = testDb()
    setup(db)

    const first = openLessonSession(db, 'topic', 'topic-s1')
    appendMessage(db, {
      sessionId: first.sessionId,
      role: 'assistant',
      content: 'First lesson message',
      createdAt: T
    })

    const second = openLessonSession(db, 'topic', 'topic-s1')
    expect(second.sessionId).toBe(first.sessionId)
    expect(second.messages).toHaveLength(1)
    expect(second.messages[0]?.content).toBe('First lesson message')
  })

  it('resumes a session after the database is reopened', () => {
    const file = join(tempDir('cairn-resume-'), 'lesson.db')
    const db = openDatabaseAt(file)
    setup(db)

    const session = openLessonSession(db, 'topic', 'topic-s1')
    appendMessage(db, {
      sessionId: session.sessionId,
      role: 'user',
      content: 'Before the restart',
      createdAt: T
    })
    db.close()

    const reopened = openDatabaseAt(file)
    const resumed = openLessonSession(reopened, 'topic', 'topic-s1')
    expect(resumed.sessionId).toBe(session.sessionId)
    expect(resumed.messages.map((message) => message.content)).toEqual(['Before the restart'])
    reopened.close()
  })
})

describe('lesson grading', () => {
  it('records evidence, marks the step passed, and ends the session', () => {
    const db = testDb()
    setup(db)
    const session = openLessonSession(db, 'topic', 'topic-s1')

    const result = recordLessonGrade(db, {
      topicSlug: 'topic',
      stepId: 'topic-s1',
      stepTitle: 'First step',
      capabilityId: 'topic.a',
      result: 'pass',
      evidenceNote: 'Answered the test correctly',
      feedback: 'Clear and specific',
      sessionId: session.sessionId
    })

    expect(result).toMatchObject({ firstAttempt: true, stepStatus: 'passed' })
    expect(result.metricId).toBeGreaterThan(0)
    expect(getStep(db, 'topic-s1')?.status).toBe('passed')

    const evidence = db
      .prepare("SELECT COUNT(*) AS count FROM evidence WHERE node_id = 'topic.a' AND kind = 'lesson'")
      .get() as { count: number }
    expect(Number(evidence.count)).toBe(1)

    const sessionRow = db
      .prepare('SELECT ended_at FROM sessions WHERE id = ?')
      .get(session.sessionId) as { ended_at: string | null }
    expect(sessionRow.ended_at).not.toBeNull()

    const metric = db
      .prepare('SELECT first_attempt FROM metrics WHERE step_id = ?')
      .get('topic-s1') as { first_attempt: string | null }
    expect(metric.first_attempt).toBe('pass')
  })

  it('keeps the session open and the step learning after a partial answer', () => {
    const db = testDb()
    setup(db)
    const session = openLessonSession(db, 'topic', 'topic-s1')

    const result = recordLessonGrade(db, {
      topicSlug: 'topic',
      stepId: 'topic-s1',
      stepTitle: 'First step',
      capabilityId: 'topic.a',
      result: 'partial',
      evidenceNote: 'Missed one rubric point',
      feedback: 'Close, but the example was missing',
      sessionId: session.sessionId
    })

    expect(result).toMatchObject({ firstAttempt: true, stepStatus: 'learning' })
    expect(result.metricId).toBeGreaterThan(0)
    expect(getStep(db, 'topic-s1')?.status).toBe('learning')

    const sessionRow = db
      .prepare('SELECT ended_at FROM sessions WHERE id = ?')
      .get(session.sessionId) as { ended_at: string | null }
    expect(sessionRow.ended_at).toBeNull()
  })

  it('marks later attempts as not first attempts', () => {
    const db = testDb()
    setup(db)

    const first = openLessonSession(db, 'topic', 'topic-s1')
    recordLessonGrade(db, {
      topicSlug: 'topic',
      stepId: 'topic-s1',
      stepTitle: 'First step',
      capabilityId: 'topic.a',
      result: 'fail',
      evidenceNote: 'No answer',
      feedback: 'Try again',
      sessionId: first.sessionId
    })

    const second = openLessonSession(db, 'topic', 'topic-s1')
    const result = recordLessonGrade(db, {
      topicSlug: 'topic',
      stepId: 'topic-s1',
      stepTitle: 'First step',
      capabilityId: 'topic.a',
      result: 'pass',
      evidenceNote: 'Correct this time',
      feedback: 'Good',
      sessionId: second.sessionId
    })

    expect(result.firstAttempt).toBe(false)
    expect(result.stepStatus).toBe('passed')
  })
})

describe('writeback', () => {
  it('applies suggested nodes, a skipped step, and a preference update', () => {
    const db = testDb()
    setup(db)

    const result = applyWriteback(db, {
      topicSlug: 'topic',
      proposal: {
        profileUpdates: [
          { field: 'preferences.correctionTone', value: 'gentle', reason: 'asked for it' }
        ],
        suggestedNodes: [
          {
            id: 'topic.c',
            label: 'Can do capability C',
            prereqs: ['topic.a'],
            related: []
          }
        ],
        planAdjustments: [
          { stepId: 'topic-s2', action: 'skip', reason: 'already demonstrated' }
        ]
      }
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.applied).toBe(3)
      expect(result.warnings).toEqual([])
    }

    expect(getStep(db, 'topic-s2')?.status).toBe('skipped')
    expect(
      db.prepare("SELECT 1 AS one FROM nodes WHERE id = 'topic.c'").get()
    ).toBeTruthy()
    expect(getProfile(db).preferences.correctionTone).toBe('gentle')
  })

  it('rejects an unknown topic', () => {
    const db = testDb()
    const result = applyWriteback(db, {
      topicSlug: 'missing',
      proposal: { profileUpdates: [], suggestedNodes: [], planAdjustments: [] }
    })
    expect(result.ok).toBe(false)
  })
})

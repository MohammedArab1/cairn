import { describe, expect, it } from 'vitest'
import { addEvidence, addNodes, getNode } from '../src/main/store/nodes'
import { createGoal, getGoalArea } from '../src/main/store/goals'
import { listMasteryEvents, setMasteryState } from '../src/main/store/mastery'
import { createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

function setup(db: ReturnType<typeof testDb>) {
  const goal = createGoal(db, {
    title: 'Senior web developer',
    description: 'Architecture and judgment.',
    scope: 'broad',
    areas: [
      {
        id: 'web.architecture',
        title: 'Architecture',
        why: 'Choose a structure.',
        targetLevel: 'deep',
        currentLevel: 'none',
        priority: 'high'
      }
    ]
  })

  createTopic(db, {
    slug: 'web-topic',
    title: 'Architecture path',
    goalId: goal.id,
    areaId: 'web.architecture',
    createdAt: NOW.toISOString()
  })

  addNodes(db, [
    {
      id: 'web-topic.forces',
      label: 'Can name the forces',
      topicSlug: 'web-topic',
      createdAt: NOW.toISOString()
    },
    {
      id: 'web-topic.choice',
      label: 'Can choose a design',
      topicSlug: 'web-topic',
      createdAt: NOW.toISOString()
    },
    {
      id: 'web-topic.evidence',
      label: 'Can record evidence',
      topicSlug: 'web-topic',
      createdAt: NOW.toISOString()
    }
  ])

  return goal
}

describe('mastery', () => {
  it('records seen without scheduling a review', () => {
    const db = testDb()
    setup(db)

    setMasteryState(db, {
      nodeId: 'web-topic.forces',
      state: 'seen',
      source: 'lesson'
    })

    const node = getNode(db, 'web-topic.forces')
    expect(node?.masteryState).toBe('seen')
    expect(node?.nextReviewAt).toBeNull()
    expect(node?.intervalDays).toBe(0)
    expect(listMasteryEvents(db, 'web-topic.forces')).toHaveLength(1)
    expect(getGoalArea(db, 'web.architecture')?.currentLevel).toBe('aware')
  })

  it('schedules a light review for practiced and a spaced review for proven', () => {
    const db = testDb()
    setup(db)

    setMasteryState(db, {
      nodeId: 'web-topic.forces',
      state: 'practiced',
      source: 'lesson-check'
    })
    const practiced = getNode(db, 'web-topic.forces')
    expect(practiced?.masteryState).toBe('practiced')
    expect(practiced?.intervalDays).toBe(1)
    expect(practiced?.nextReviewAt).not.toBeNull()

    setMasteryState(db, {
      nodeId: 'web-topic.choice',
      state: 'proven',
      source: 'lesson-check'
    })
    const proven = getNode(db, 'web-topic.choice')
    expect(proven?.masteryState).toBe('proven')
    expect(proven?.intervalDays).toBe(1)
    expect(proven?.nextReviewAt).not.toBeNull()
    expect(getGoalArea(db, 'web.architecture')?.currentLevel).toBe('working')
  })

  it('still infers mastery from graded evidence for compatibility', () => {
    const db = testDb()
    setup(db)

    addEvidence(db, {
      nodeId: 'web-topic.evidence',
      kind: 'lesson',
      result: 'pass',
      createdAt: NOW.toISOString()
    })

    expect(getNode(db, 'web-topic.evidence')?.masteryState).toBe('proven')
  })
})

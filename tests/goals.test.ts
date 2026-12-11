import { describe, expect, it } from 'vitest'
import type { GoalMapAreaDraft } from '../src/shared/learning'
import {
  activeGoalSnapshot,
  createGoal,
  getActiveGoal,
  getGoal,
  getGoalArea,
  goalSnapshot,
  listActiveGoalSummaries,
  rankGoalGaps,
  recordGoalFeedback,
  updateGoalArea
} from '../src/main/store/goals'
import { testDb } from './helpers'

const AREAS: GoalMapAreaDraft[] = [
  {
    id: 'web.architecture',
    title: 'Architecture patterns',
    why: 'Choose and defend a structure.',
    targetLevel: 'deep',
    currentLevel: 'aware',
    priority: 'high'
  },
  {
    id: 'web.testing',
    title: 'Testing and quality',
    why: 'Keep the system correct as it changes.',
    targetLevel: 'working',
    currentLevel: 'none',
    priority: 'medium'
  },
  {
    id: 'web.api',
    title: 'API design',
    why: 'Contracts are part of the architecture.',
    targetLevel: 'working',
    currentLevel: 'working',
    priority: 'low'
  }
]

function setup(db: ReturnType<typeof testDb>) {
  return createGoal(db, {
    title: 'Senior web developer',
    description: 'Make better architecture decisions.',
    scope: 'broad',
    areas: AREAS
  })
}

describe('goal map', () => {
  it('creates a goal and ranks the largest high-priority gap first', () => {
    const db = testDb()
    const goal = setup(db)
    const snapshot = goalSnapshot(db, goal.id)

    expect(goal.areas).toHaveLength(3)
    expect(rankGoalGaps(db, goal.id).map((area) => area.id)).toEqual([
      'web.architecture',
      'web.testing'
    ])
    expect(snapshot?.nextGap?.id).toBe('web.architecture')
  })

  it('removes an area from the gap queue when it is marked enough', () => {
    const db = testDb()
    const goal = setup(db)

    recordGoalFeedback(db, {
      goalId: goal.id,
      areaId: 'web.architecture',
      action: 'enough'
    })

    const snapshot = goalSnapshot(db, goal.id)
    expect(getGoalArea(db, 'web.architecture')?.status).toBe('enough')
    expect(snapshot?.nextGap?.id).toBe('web.testing')
  })

  it('raises the target when the learner asks to go deeper', () => {
    const db = testDb()
    const goal = setup(db)

    recordGoalFeedback(db, {
      goalId: goal.id,
      areaId: 'web.testing',
      action: 'deeper'
    })

    expect(getGoalArea(db, 'web.testing')?.targetLevel).toBe('deep')
    expect(getGoalArea(db, 'web.testing')?.status).toBe('active')
  })

  it('lets the learner correct current, target, and priority directly', () => {
    const db = testDb()
    const goal = setup(db)

    updateGoalArea(db, {
      areaId: 'web.testing',
      patch: {
        currentLevel: 'working',
        targetLevel: 'working',
        priority: 'low'
      }
    })

    const area = getGoalArea(db, 'web.testing')
    expect(area).toMatchObject({
      currentLevel: 'working',
      targetLevel: 'working',
      priority: 'low'
    })
    expect(rankGoalGaps(db, goal.id).map((item) => item.id)).toEqual(['web.architecture'])
  })

  it('supports multiple active goals and lists them for the switcher', () => {
    const db = testDb()
    const first = setup(db)
    const second = createGoal(db, {
      title: 'Cryptography for web apps',
      description: 'Working knowledge, not theory.',
      scope: 'focused',
      areas: [
        {
          id: 'crypto.hashing',
          title: 'Password hashing',
          why: 'Most auth bugs start here.',
          targetLevel: 'working',
          currentLevel: 'none',
          priority: 'high'
        },
        {
          id: 'crypto.sessions',
          title: 'Sessions and JWTs',
          why: 'The rest of authentication depends on it.',
          targetLevel: 'working',
          currentLevel: 'none',
          priority: 'high'
        },
        {
          id: 'crypto.tls',
          title: 'TLS',
          why: 'The baseline for every web app.',
          targetLevel: 'aware',
          currentLevel: 'aware',
          priority: 'medium'
        }
      ]
    })

    expect(getGoal(db, first.id)?.status).toBe('active')
    expect(getGoal(db, second.id)?.status).toBe('active')
    expect(getActiveGoal(db)?.id).toBe(second.id)

    const summaries = listActiveGoalSummaries(db)
    expect(summaries).toHaveLength(2)
    expect(summaries[0]?.id).toBe(second.id)
    expect(summaries[1]?.id).toBe(first.id)
    expect(goalSnapshot(db, first.id)?.goal.id).toBe(first.id)
    expect(activeGoalSnapshot(db)?.goal.id).toBe(second.id)
  })
})

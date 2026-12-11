import { describe, expect, it } from 'vitest'
import { buildLearnerContext, estimateTokens } from '../src/main/store/context'
import { createGoal } from '../src/main/store/goals'
import { addNodes } from '../src/main/store/nodes'
import { createTopic } from '../src/main/store/topics'
import { NOW, seedDemo, testDb } from './helpers'

describe('learner context', () => {
  it('renders profile, topic, plan, and capability states', () => {
    const db = testDb()
    seedDemo(db)

    const context = buildLearnerContext(db, { topicSlug: 'python', now: NOW })

    expect(context.text).toContain('# Learner')
    expect(context.text).toContain('Build a small CLI tool')
    expect(context.text).toContain('Python basics')
    expect(context.text).toContain('Loops')
    expect(context.text).toContain('Can write a for loop')
    expect(context.text).toContain('Unknown')
    expect(context.nodes).toHaveLength(3)
    expect(context.sections).toHaveLength(5)
    expect(context.estimatedTokens).toBeLessThanOrEqual(2000)
  })

  it('limits capability output to the section budget', () => {
    const db = testDb()
    seedDemo(db)

    const extra = Array.from({ length: 120 }, (_, index) => ({
      id: `python.extra-${index}`,
      label: `Can do an extremely specific thing number ${index} with a deliberately long label to push the context over budget`,
      topicSlug: 'python',
      createdAt: NOW.toISOString()
    }))
    addNodes(db, extra)

    const context = buildLearnerContext(db, { topicSlug: 'python', now: NOW })
    expect(context.estimatedTokens).toBeLessThanOrEqual(2100)
    expect(estimateTokens(context.text)).toBe(context.estimatedTokens)
  })

  it('accepts an explicit node subset', () => {
    const db = testDb()
    seedDemo(db)

    const context = buildLearnerContext(db, {
      topicSlug: 'python',
      nodeIds: ['python.loops'],
      now: NOW
    })

    expect(context.nodes).toHaveLength(1)
    expect(context.text).toContain('Can write a for loop')
    expect(context.text).not.toContain('Can write a list comprehension')
  })

  it('includes the goal and area for a linked lesson', () => {
    const db = testDb()
    const goal = createGoal(db, {
      title: 'Senior web developer',
      description: 'Make better architecture decisions.',
      scope: 'broad',
      areas: [
        {
          id: 'web.architecture',
          title: 'Architecture patterns',
          why: 'Choose and defend a structure.',
          targetLevel: 'deep',
          currentLevel: 'aware',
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
      }
    ])

    const context = buildLearnerContext(db, { topicSlug: 'web-topic', now: NOW })
    expect(context.text).toContain('# Goal')
    expect(context.text).toContain('Senior web developer')
    expect(context.text).toContain('# Area')
    expect(context.text).toContain('Architecture patterns')
    expect(context.text).toContain('Why: Choose and defend a structure.')
    expect(context.text).toContain('Target level: deep')
  })
})

import { describe, expect, it } from 'vitest'
import { buildLearnerContext, estimateTokens } from '../src/main/store/context'
import { addNodes } from '../src/main/store/nodes'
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
    expect(context.sections).toHaveLength(4)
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
})

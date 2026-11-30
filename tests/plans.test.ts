import { describe, expect, it } from 'vitest'
import { mockIntake, mockPlan } from '../src/main/ai/fixtures'
import { addNodes, listEdges, listNodes } from '../src/main/store/nodes'
import { savePlan } from '../src/main/store/plans'
import { getTopic } from '../src/main/store/topics'
import type { TopicBrief } from '../src/shared/learning'
import { testDb } from './helpers'

function fixture(title = 'Test topic'): {
  brief: TopicBrief
  steps: ReturnType<typeof mockPlan>['steps']
} {
  const intake = mockIntake(title)
  const destination = intake.destinationOptions[0]
  const answers = intake.questions.map((question) => ({
    questionId: question.id,
    question: question.text,
    answer: question.options[0]
  }))
  const plan = mockPlan({ topic: title, intake, destination, answers, sessionMinutes: 30 })

  return {
    brief: {
      request: title,
      topicTitle: intake.topicTitle,
      destination,
      answers,
      sessionMinutes: 30,
      assumptions: intake.assumptions,
      intake
    },
    steps: plan.steps
  }
}

describe('savePlan', () => {
  it('saves the topic, nodes, edges, steps, and brief in one transaction', () => {
    const db = testDb()
    const { brief, steps } = fixture()

    const result = savePlan(db, { brief, steps })

    expect(result.topic.slug).toBe('test-topic')
    expect(result.topic.brief?.destination.label).toBe(brief.destination.label)
    expect(result.topic.sessionMinutes).toBe(30)
    expect(result.steps).toHaveLength(5)
    expect(result.steps.map((step) => step.id)).toEqual([
      'test-topic-s1',
      'test-topic-s2',
      'test-topic-s3',
      'test-topic-s4',
      'test-topic-s5'
    ])
    expect(result.warnings).toEqual([])
    expect(listNodes(db)).toHaveLength(5)
    expect(listEdges(db, 'prereq')).toHaveLength(4)
  })

  it('drops a prerequisite link that does not exist and reports it', () => {
    const db = testDb()
    const { brief, steps } = fixture('Missing link')
    steps[0].capability.prereqs.push('missing.node')

    const result = savePlan(db, { brief, steps })

    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain('missing.node')
    expect(listEdges(db, 'prereq').some((edge) => edge.toId === 'missing.node')).toBe(false)
  })

  it('keeps a prerequisite link to an existing node', () => {
    const db = testDb()
    addNodes(db, [
      {
        id: 'known.node',
        label: 'An existing capability',
        topicSlug: 'other',
        createdAt: new Date().toISOString()
      }
    ])

    const { brief, steps } = fixture('Existing link')
    steps[0].capability.prereqs.push('known.node')

    const result = savePlan(db, { brief, steps })

    expect(result.warnings).toEqual([])
    expect(
      listEdges(db, 'prereq').some(
        (edge) => edge.fromId === steps[0].capability.id && edge.toId === 'known.node'
      )
    ).toBe(true)
  })

  it('deduplicates topic slugs', () => {
    const db = testDb()
    const first = savePlan(db, fixture('Same title'))
    const second = savePlan(db, fixture('Same title'))

    expect(first.topic.slug).toBe('same-title')
    expect(second.topic.slug).toBe('same-title-2')
  })

  it('round-trips the full brief', () => {
    const db = testDb()
    const { brief, steps } = fixture()
    const result = savePlan(db, { brief, steps })
    const stored = getTopic(db, result.topic.slug)

    expect(stored?.brief).not.toBeNull()
    expect(stored?.brief?.topicTitle).toBe(brief.topicTitle)
    expect(stored?.brief?.answers).toHaveLength(3)
    expect(stored?.brief?.intake.destinationOptions).toHaveLength(3)
  })
})

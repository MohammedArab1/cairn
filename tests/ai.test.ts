import { describe, expect, it } from 'vitest'
import { mockIntake, mockPlan } from '../src/main/ai/fixtures'
import { extractJson } from '../src/main/ai/json'
import {
  applyWritebackSchema,
  diagnoseResultSchema,
  gradeResultSchema,
  intakeResultSchema,
  planRequestSchema,
  planResultSchema,
  profileProposalSchema,
  profileVerificationQuestionsSchema,
  quickCaptureRequestSchema,
  quickCaptureSchema,
  recommendResultSchema,
  savePlanSchema,
  writebackResultSchema
} from '../src/main/ai/schemas'
import type { PlanRequest, TopicBrief } from '../src/shared/learning'

const topic = 'The Dhu al-Qarnayn debate'
const intake = mockIntake(topic)
const destination = intake.destinationOptions[1]
const answers = intake.questions.map((question, index) => ({
  questionId: question.id,
  question: question.text,
  answer: question.options[index % question.options.length]
}))
const request: PlanRequest = { topic, intake, destination, answers, sessionMinutes: 30 }
const plan = mockPlan(request)
const brief: TopicBrief = {
  request: topic,
  topicTitle: intake.topicTitle,
  destination,
  answers,
  sessionMinutes: 30,
  assumptions: intake.assumptions,
  intake
}

describe('extractJson', () => {
  it('parses a plain object', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 })
  })

  it('parses a fenced code block', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 })
  })

  it('ignores prose around the object and braces inside strings', () => {
    expect(extractJson('Here is the result: {"a":"} and {"} — done.')).toEqual({
      a: '} and {'
    })
  })

  it('throws when there is no object', () => {
    expect(() => extractJson('no json here')).toThrow(/No JSON/)
  })

  it('throws when the object is not closed', () => {
    expect(() => extractJson('{"a": 1')).toThrow(/not closed/)
  })
})

describe('AI schemas', () => {
  it('accepts a valid intake', () => {
    const parsed = intakeResultSchema.safeParse(intake)
    expect(parsed.success).toBe(true)
  })

  it('rejects an intake without exactly three questions', () => {
    const bad = { ...intake, questions: intake.questions.slice(0, 2) }
    expect(intakeResultSchema.safeParse(bad).success).toBe(false)
  })

  it('accepts a valid plan and request', () => {
    expect(planResultSchema.safeParse(plan).success).toBe(true)
    expect(planRequestSchema.safeParse(request).success).toBe(true)
  })

  it('rejects a plan with fewer than four steps', () => {
    const bad = { steps: plan.steps.slice(0, 3) }
    expect(planResultSchema.safeParse(bad).success).toBe(false)
  })

  it('rejects duplicate capability ids', () => {
    const copy = JSON.parse(JSON.stringify(plan)) as typeof plan
    copy.steps[1].capability.id = copy.steps[0].capability.id
    expect(planResultSchema.safeParse(copy).success).toBe(false)
  })

  it('normalizes uppercase identifiers', () => {
    const copy = JSON.parse(JSON.stringify(plan)) as typeof plan
    copy.steps[0].capability.id = 'Test.Topic.Foundations'
    const parsed = planResultSchema.parse(copy)
    expect(parsed.steps[0].capability.id).toBe('test.topic.foundations')
  })

  it('accepts a save payload with a brief', () => {
    const parsed = savePlanSchema.safeParse({ brief, steps: plan.steps })
    expect(parsed.success).toBe(true)
  })

  it('accepts a valid grade result', () => {
    const parsed = gradeResultSchema.safeParse({
      result: 'pass',
      feedback: 'Clear and specific',
      missedPoints: [],
      evidenceNote: 'Answered all rubric points'
    })
    expect(parsed.success).toBe(true)
  })

  it('rejects an invalid grade result', () => {
    const parsed = gradeResultSchema.safeParse({
      result: 'excellent',
      feedback: 'Great',
      missedPoints: [],
      evidenceNote: 'Nope'
    })
    expect(parsed.success).toBe(false)
  })

  it('accepts a model-chosen diagnosis question', () => {
    const parsed = diagnoseResultSchema.safeParse({
      done: false,
      targetNodeId: 'test.node',
      question: 'Explain the idea without notes.',
      rubric: ['Core idea', 'One example']
    })
    expect(parsed.success).toBe(true)
  })

  it('rejects a diagnosis without a question or rubric', () => {
    expect(
      diagnoseResultSchema.safeParse({
        done: false,
        targetNodeId: 'test.node',
        question: '',
        rubric: ['Core idea']
      }).success
    ).toBe(false)

    expect(
      diagnoseResultSchema.safeParse({
        done: false,
        targetNodeId: 'test.node',
        question: 'Explain the idea.',
        rubric: []
      }).success
    ).toBe(false)
  })

  it('allows a finished diagnosis with empty fields', () => {
    expect(diagnoseResultSchema.safeParse({ done: true }).success).toBe(true)
  })

  it('accepts a quick-ask capture and an empty capture', () => {
    expect(
      quickCaptureSchema.safeParse({
        topic: 'Monads',
        capabilities: [{ label: 'Can explain what a monad is' }]
      }).success
    ).toBe(true)

    expect(
      quickCaptureSchema.safeParse({ topic: '', capabilities: [] }).success
    ).toBe(true)
  })

  it('rejects a quick-ask capture with a too-short label', () => {
    expect(
      quickCaptureSchema.safeParse({
        topic: 'Monads',
        capabilities: [{ label: 'X' }]
      }).success
    ).toBe(false)
  })

  it('validates a quick-ask capture request', () => {
    expect(
      quickCaptureRequestSchema.safeParse({
        question: 'What is a monad?',
        answer: 'A monad is a way to sequence computations.'
      }).success
    ).toBe(true)

    expect(
      quickCaptureRequestSchema.safeParse({ question: '', answer: 'Answer' }).success
    ).toBe(false)
  })

  it('accepts a profile proposal and rejects duplicate capabilities', () => {
    const valid = {
      summary: 'A software engineer',
      background: ['Software engineer'],
      goals: ['Get better at systems design'],
      areas: [
        {
          title: 'TypeScript',
          capabilities: [
            {
              label: 'Can explain how narrowing works',
              claim: 'pass',
              evidence: 'Uses TypeScript daily',
              prereqs: []
            }
          ]
        }
      ]
    }

    expect(profileProposalSchema.safeParse(valid).success).toBe(true)
    expect(
      profileProposalSchema.safeParse({
        ...valid,
        areas: [
          {
            title: 'TypeScript',
            capabilities: [
              valid.areas[0].capabilities[0],
              valid.areas[0].capabilities[0]
            ]
          }
        ]
      }).success
    ).toBe(false)
  })

  it('accepts verification questions for selected claims', () => {
    expect(
      profileVerificationQuestionsSchema.safeParse({
        questions: [
          {
            nodeId: 'typescript.explain-narrowing',
            prompt: 'Explain how narrowing works in your own words.',
            rubric: ['Names a concrete case', 'Does not invent a rule']
          }
        ]
      }).success
    ).toBe(true)
  })

  it('accepts recommendation suggestions', () => {
    const parsed = recommendResultSchema.safeParse({
      suggestions: [
        {
          topic: 'Topic A',
          nodeIds: ['test.next'],
          reason: 'You know the prerequisite; this is the next gap.',
          estimatedMinutes: 30
        }
      ]
    })
    expect(parsed.success).toBe(true)
  })

  it('rejects empty node ids and out-of-range estimates', () => {
    expect(
      recommendResultSchema.safeParse({
        suggestions: [
          {
            topic: 'Topic A',
            nodeIds: [],
            reason: 'A reason that is long enough.',
            estimatedMinutes: 30
          }
        ]
      }).success
    ).toBe(false)

    expect(
      recommendResultSchema.safeParse({
        suggestions: [
          {
            topic: 'Topic A',
            nodeIds: ['test.next'],
            reason: 'A reason that is long enough.',
            estimatedMinutes: 5
          }
        ]
      }).success
    ).toBe(false)
  })

  it('accepts a writeback proposal and its apply payload', () => {
    const proposal = {
      evidence: [
        { nodeId: 'test.node', kind: 'lesson', result: 'pass', note: 'Demonstrated' }
      ],
      profileUpdates: [
        {
          field: 'preferences.correctionTone',
          value: 'gentle',
          reason: 'Asked for gentler feedback'
        }
      ],
      suggestedNodes: [
        {
          id: 'test.next',
          label: 'Can do the next thing',
          prereqs: ['test.node'],
          related: []
        }
      ],
      planAdjustments: [{ stepId: 's1', action: 'skip', reason: 'Already known' }]
    }

    expect(writebackResultSchema.safeParse(proposal).success).toBe(true)
    expect(
      applyWritebackSchema.safeParse({ topicSlug: 'test', proposal }).success
    ).toBe(true)
  })
})

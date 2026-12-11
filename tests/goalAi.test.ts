import { describe, expect, it } from 'vitest'
import { mockGoalIntake, mockGoalMap, mockGoalPlan } from '../src/main/ai/fixtures'
import {
  goalIntakeResultSchema,
  goalMapResultSchema,
  goalPlanResultSchema
} from '../src/main/ai/schemas'
import { createGoal, getGoalArea } from '../src/main/store/goals'
import { testDb } from './helpers'

const GOAL = 'I want to become a senior web developer and make better architecture decisions'

describe('goal AI fixtures', () => {
  it('generates a short, structured questionnaire for the goal', () => {
    const intake = mockGoalIntake({ goal: GOAL })
    expect(goalIntakeResultSchema.safeParse(intake).success).toBe(true)
    expect(intake.questions.length).toBeGreaterThanOrEqual(3)
    expect(intake.questions.every((question) => question.options.length >= 2)).toBe(true)
    expect(intake.questions.every((question) => question.kind === 'single' || question.kind === 'multi')).toBe(true)
  })

  it('builds a valid map from the generated answers', () => {
    const intake = mockGoalIntake({ goal: GOAL })
    const answers = intake.questions.map((question) => ({
      questionId: question.id,
      question: question.text,
      answers: [question.options[0]]
    }))
    const map = mockGoalMap({ goal: GOAL, answers })
    expect(goalMapResultSchema.safeParse(map).success).toBe(true)
    expect(map.areas.length).toBeGreaterThanOrEqual(3)
  })

  it('builds a valid mini-plan for a generated area', () => {
    const db = testDb()
    const intake = mockGoalIntake({ goal: GOAL })
    const map = mockGoalMap({
      goal: GOAL,
      answers: intake.questions.map((question) => ({
        questionId: question.id,
        question: question.text,
        answers: [question.options[0]]
      }))
    })

    const goal = createGoal(db, {
      title: map.goalTitle,
      description: GOAL,
      scope: map.scope,
      areas: map.areas
    })
    const area = getGoalArea(db, map.areas[0]?.id ?? '')
    expect(area).not.toBeNull()

    const plan = mockGoalPlan(area!)
    expect(goalPlanResultSchema.safeParse(plan).success).toBe(true)
    expect(plan.steps.length).toBeGreaterThanOrEqual(2)
    expect(goal.areas.length).toBe(map.areas.length)
  })
})

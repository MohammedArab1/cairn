import { randomUUID } from 'crypto'
import type {
  GoalArea,
  GoalIntakeRequest,
  GoalIntakeResult,
  GoalMapRequest,
  GoalMapResult,
  GoalPlanRequest,
  PlanResult,
  SearchSource
} from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { searchForAction, sourcesBlock } from '../search'
import { buildLearnerContext } from '../store/context'
import { getGoal, getGoalArea } from '../store/goals'
import { listTopicSummaries } from '../store/lessons'
import { listNodes } from '../store/nodes'
import type { Db } from '../store/sqlite'
import { createProvider } from './factory'
import { mockGoalIntake, mockGoalMap, mockGoalPlan } from './fixtures'
import { runJsonAction } from './runAction'
import { goalIntakeResultSchema, goalMapResultSchema, goalPlanResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

const MASTERY_RANK: Record<string, number> = {
  proven: 3,
  practiced: 2,
  seen: 1,
  unknown: 0
}

function topMasteryNodeIds(db: Db, limit: number): string[] {
  return listNodes(db)
    .sort(
      (a, b) =>
        (MASTERY_RANK[b.masteryState] ?? 0) - (MASTERY_RANK[a.masteryState] ?? 0) ||
        a.label.localeCompare(b.label)
    )
    .slice(0, limit)
    .map((node) => node.id)
}

export interface GoalIntakeOutcome {
  intake: GoalIntakeResult
  sources: SearchSource[]
}

export async function runGoalIntake(
  db: Db,
  settings: Settings,
  input: GoalIntakeRequest
): Promise<GoalIntakeOutcome> {
  const bundle = await searchForAction(db, settings, 'goal-intake', {
    goal: input.goal
  })
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const learner = buildLearnerContext(db, {
    nodeIds: topMasteryNodeIds(db, 30)
  }).text

  const context = ['# Goal request', `Goal: ${input.goal}`, learner, sourcesBlock(bundle)]
    .filter(Boolean)
    .join('\n\n')

  const intake = await runJsonAction({
    provider,
    settings: effective,
    action: 'goal-intake',
    context,
    schema: goalIntakeResultSchema,
    maxTokens: 2500,
    mock: () => mockGoalIntake(input)
  })

  return { intake, sources: bundle.sources }
}

export interface GoalMapOutcome {
  map: GoalMapResult
  sources: SearchSource[]
}

export async function runGoalMap(
  db: Db,
  settings: Settings,
  input: GoalMapRequest
): Promise<GoalMapOutcome> {
  const bundle = await searchForAction(db, settings, 'goal-map', {
    goal: input.goal
  })
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const learner = buildLearnerContext(db, {
    nodeIds: topMasteryNodeIds(db, 30)
  }).text

  const answers = input.answers
    .map((answer) => `- ${answer.question}\n  ${answer.answers.join('; ')}`)
    .join('\n')

  const context = [
    '# Goal',
    input.goal,
    '# Answers',
    answers,
    learner,
    sourcesBlock(bundle)
  ]
    .filter(Boolean)
    .join('\n\n')

  const map = await runJsonAction({
    provider,
    settings: effective,
    action: 'goal-map',
    context,
    schema: goalMapResultSchema,
    maxTokens: 4000,
    mock: () => mockGoalMap(input)
  })

  return { map, sources: bundle.sources }
}

export interface GoalPlanOutcome {
  plan: PlanResult
  area: GoalArea
  sources: SearchSource[]
}

export async function runGoalPlan(
  db: Db,
  settings: Settings,
  input: GoalPlanRequest
): Promise<GoalPlanOutcome> {
  const goal = getGoal(db, input.goalId)
  if (!goal) throw new Error('Goal not found.')

  const area = getGoalArea(db, input.areaId)
  if (!area || area.goalId !== goal.id) throw new Error('Goal area not found.')

  const bundle = await searchForAction(db, settings, 'goal-plan', {
    goal: goal.title,
    area: area.title
  })

  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const learner = buildLearnerContext(db, {
    nodeIds: topMasteryNodeIds(db, 40)
  }).text

  const existing = listTopicSummaries(db)
    .filter((topic) => topic.areaId === area.id)
    .map((topic) => `- ${topic.title}: ${topic.passedCount}/${topic.stepCount} covered`)
    .join('\n')

  const context = [
    '# Goal',
    `Title: ${goal.title}`,
    `Scope: ${goal.scope}`,
    `Description: ${goal.description || goal.title}`,
    '# Area',
    `Title: ${area.title}`,
    `Why it matters: ${area.why}`,
    `Current level: ${area.currentLevel}`,
    `Target level: ${area.targetLevel}`,
    `Priority: ${area.priority}`,
    existing ? '# Existing lessons in this area' : '',
    existing,
    learner,
    sourcesBlock(bundle)
  ]
    .filter(Boolean)
    .join('\n\n')

  const plan = await runJsonAction({
    provider,
    settings: effective,
    action: 'goal-plan',
    context,
    schema: goalPlanResultSchema,
    maxTokens: 6000,
    mock: () => mockGoalPlan(area)
  })

  return { plan, area, sources: bundle.sources }
}

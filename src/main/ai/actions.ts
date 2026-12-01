import { randomUUID } from 'crypto'
import type { IntakeResult, PlanRequest, PlanResult } from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { buildLearnerContext } from '../store/context'
import { listNodes, nodeStates } from '../store/nodes'
import type { Db } from '../store/sqlite'
import { createProvider } from './factory'
import { mockIntake, mockPlan } from './fixtures'
import { runJsonAction } from './runAction'
import { intakeResultSchema, planResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

function topKnownNodeIds(db: Db, limit: number): string[] {
  const nodes = listNodes(db)
  if (nodes.length === 0) return []

  return [...nodeStates(db, nodes).values()]
    .filter((node) => node.status === 'known')
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit)
    .map((node) => node.id)
}

export async function runIntake(db: Db, settings: Settings, topic: string): Promise<IntakeResult> {
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, { requireKey: true, sessionId: randomUUID() })
  const learner = buildLearnerContext(db, { nodeIds: topKnownNodeIds(db, 20) }).text
  const context = ['# Request', `The learner wants to learn: ${topic}`, learner]
    .filter(Boolean)
    .join('\n\n')

  return runJsonAction({
    provider,
    settings: effective,
    action: 'intake',
    context,
    schema: intakeResultSchema,
    maxTokens: 2500,
    mock: () => mockIntake(topic)
  })
}

export async function runPlan(
  db: Db,
  settings: Settings,
  input: PlanRequest
): Promise<PlanResult> {
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, { requireKey: true, sessionId: randomUUID() })
  const learner = buildLearnerContext(db, { nodeIds: topKnownNodeIds(db, 30) }).text

  const request = [
    '# Request',
    `Topic: ${input.topic}`,
    `Destination: ${input.destination.label} (${input.destination.impliedDepth})`,
    `Session minutes: ${input.sessionMinutes}`,
    'Answers:',
    ...input.answers.map((answer) => `- ${answer.question}\n  ${answer.answer}`),
    `Confirmed assumption: ${input.intake.assumptions}`
  ].join('\n')

  const context = [learner, request].filter(Boolean).join('\n\n')

  return runJsonAction({
    provider,
    settings: effective,
    action: 'plan',
    context,
    schema: planResultSchema,
    maxTokens: 6000,
    mock: () => mockPlan(input)
  })
}

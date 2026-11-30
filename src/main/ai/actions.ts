import { randomUUID } from 'crypto'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import type { z } from 'zod'
import type {
  AiError,
  AiErrorCode,
  IntakeResult,
  PlanRequest,
  PlanResult
} from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { promptsSourceDir, promptsTargetDir } from '../prompts'
import { buildLearnerContext } from '../store/context'
import { listNodes, nodeStates } from '../store/nodes'
import type { Db } from '../store/sqlite'
import { createProvider } from './factory'
import { mockIntake, mockPlan } from './fixtures'
import { extractJson } from './json'
import type { ChatMessage, Provider } from './provider'
import { formatIssues, intakeResultSchema, planResultSchema } from './schemas'

export class AiActionError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
    public readonly detail?: string
  ) {
    super(message)
    this.name = 'AiActionError'
  }
}

function effectiveSettings(settings: Settings): Settings {
  return process.argv.includes('--mock-ai') ? { ...settings, provider: 'mock' } : settings
}

function topKnownNodeIds(db: Db, limit: number): string[] {
  const nodes = listNodes(db)
  if (nodes.length === 0) return []

  return [...nodeStates(db, nodes).values()]
    .filter((node) => node.status === 'known')
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit)
    .map((node) => node.id)
}

function readPrompt(name: string): string {
  const target = join(promptsTargetDir(), `${name}.md`)
  if (existsSync(target)) return readFileSync(target, 'utf8')
  return readFileSync(join(promptsSourceDir(), `${name}.md`), 'utf8')
}

type Validation<T> = { ok: true; data: T } | { ok: false; error: string }

function parseAndValidate<T>(text: string, schema: z.ZodType<T>): Validation<T> {
  try {
    const parsed = schema.safeParse(extractJson(text))
    if (parsed.success) return { ok: true, data: parsed.data }
    return { ok: false, error: formatIssues(parsed.error) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

async function runJsonAction<T>(options: {
  provider: Provider
  settings: Settings
  action: 'intake' | 'plan'
  context: string
  schema: z.ZodType<T>
  maxTokens: number
  mock: () => T
}): Promise<T> {
  if (options.provider.kind === 'mock') {
    await new Promise((resolve) => setTimeout(resolve, 350))
    return options.mock()
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: readPrompt('system') },
    {
      role: 'user',
      content: `${readPrompt(options.action)}\n\n${options.context}\n\nReturn one JSON object and nothing else.`
    }
  ]

  const first = await options.provider.chat({
    model: options.settings.model,
    messages,
    maxTokens: options.maxTokens,
    temperature: 0.2
  })
  const firstCheck = parseAndValidate(first.text, options.schema)
  if (firstCheck.ok) return firstCheck.data

  const repairMessages: ChatMessage[] = [
    ...messages,
    { role: 'assistant', content: first.text },
    {
      role: 'user',
      content: `Your previous output was invalid: ${firstCheck.error}\n\nReturn only the corrected JSON object, with no commentary and no code fences.`
    }
  ]

  const second = await options.provider.chat({
    model: options.settings.model,
    messages: repairMessages,
    maxTokens: options.maxTokens,
    temperature: 0
  })
  const secondCheck = parseAndValidate(second.text, options.schema)
  if (secondCheck.ok) return secondCheck.data

  throw new AiActionError(
    'invalid_shape',
    'The model did not return a usable result after one repair attempt.',
    secondCheck.error
  )
}

export async function runIntake(db: Db, settings: Settings, topic: string): Promise<IntakeResult> {
  const effective = effectiveSettings(settings)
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
  const effective = effectiveSettings(settings)
  const provider = await createProvider(effective, { requireKey: true, sessionId: randomUUID() })
  const learner = buildLearnerContext(db, { nodeIds: topKnownNodeIds(db, 30) }).text

  const request = [
    '# Request',
    `Topic: ${input.topic}`,
    `Destination: ${input.destination.label} (${input.destination.impliedDepth})`,
    `Session minutes: ${input.sessionMinutes}`,
    'Answers:',
    ...input.answers.map((answer) => `- ${answer.question}\n  ${answer.answer}`),
    `Assumptions: ${input.intake.assumptions}`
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

export function toAiError(error: unknown): AiError {
  if (error instanceof AiActionError) {
    return { code: error.code, message: error.message, detail: error.detail }
  }

  const message = error instanceof Error ? error.message : String(error)
  if (/No API key/i.test(message)) {
    return { code: 'no_key', message: 'No API key saved. Add one in Settings.' }
  }

  return { code: 'provider', message }
}

import { randomUUID } from 'crypto'
import type {
  QuickAdded,
  QuickAskInput,
  QuickCaptureInput,
  SearchSource
} from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { readPromptFile } from '../prompts'
import { searchForAction, sourcesBlock } from '../search'
import { captureQuickAsk } from '../store/quick'
import type { Db } from '../store/sqlite'
import { createProvider } from './factory'
import type { ChatMessage } from './provider'
import { runJsonAction } from './runAction'
import { quickCaptureSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

let captureQueue: Promise<unknown> = Promise.resolve()

async function captureQuick(
  db: Db,
  settings: Settings,
  input: QuickCaptureInput
): Promise<QuickAdded[]> {
  const bundle = await searchForAction(db, settings, 'quick-capture', {
    question: input.question
  })
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })
  const context = [
    '# Question',
    input.question,
    '# Answer',
    input.answer.slice(0, 4000),
    sourcesBlock(bundle)
  ].join('\n\n')

  const result = await runJsonAction({
    provider,
    settings: effective,
    action: 'quick-capture',
    context,
    schema: quickCaptureSchema,
    maxTokens: 1000,
    mock: () => ({
      topic: 'Quick question',
      capabilities: [{ label: 'Can explain the quick-asked topic' }]
    })
  })

  if (!result.topic || result.capabilities.length === 0) return []
  return captureQuickAsk(db, result.topic, result.capabilities, input.question)
}

/**
 * Captures the topic after the answer has been shown. Calls are serialized so
 * two quick follow-ups cannot race on the same capability id.
 */
export function captureQuickAnswer(
  db: Db,
  settings: Settings,
  input: QuickCaptureInput
): Promise<QuickAdded[]> {
  const run = captureQueue.then(() => captureQuick(db, settings, input))
  captureQueue = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export async function askQuick(
  db: Db,
  settings: Settings,
  input: QuickAskInput,
  onDelta: (delta: string) => void
): Promise<{ message: string; sources: SearchSource[] }> {
  const bundle = await searchForAction(db, settings, 'quick', {
    question: input.question
  })
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const system = [readPromptFile('quick'), sourcesBlock(bundle)]
    .filter(Boolean)
    .join('\n\n')
  const messages: ChatMessage[] = [{ role: 'system', content: system }]

  for (const message of input.messages.slice(-10)) {
    messages.push({
      role: message.role,
      content: message.content.slice(0, 6000)
    })
  }

  messages.push({ role: 'user', content: input.question })

  const response = await provider.streamChat(
    {
      model: effective.model,
      messages,
      maxTokens: 2500,
      temperature: 0.4
    },
    { onDelta }
  )

  const message = response.text.trim()
  if (!message) throw new Error('The provider returned an empty reply.')
  return { message, sources: bundle.sources }
}

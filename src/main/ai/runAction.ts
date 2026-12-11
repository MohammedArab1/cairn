import type { z } from 'zod'
import type { Settings } from '../../shared/types'
import { readPromptFile } from '../prompts'
import { AiActionError } from './errors'
import { extractJson } from './json'
import type { ChatMessage, Provider } from './provider'
import { formatIssues } from './schemas'

export type ActionName =
  | 'intake'
  | 'plan'
  | 'goal-intake'
  | 'goal-map'
  | 'goal-plan'
  | 'grade'
  | 'writeback'
  | 'diagnose'
  | 'source-relevance'
  | 'recommend'
  | 'quick-capture'
  | 'profile-capture'
  | 'profile-verify'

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

export async function runJsonAction<T>(options: {
  provider: Provider
  settings: Settings
  action: ActionName
  context: string
  schema: z.ZodType<T>
  maxTokens: number
  mock: () => T
}): Promise<T> {
  if (options.provider.kind === 'mock') {
    await new Promise((resolve) => setTimeout(resolve, 350))
    const parsed = options.schema.safeParse(options.mock())
    if (!parsed.success) {
      throw new AiActionError(
        'invalid_shape',
        'The mock fixture does not match the action schema.',
        formatIssues(parsed.error)
      )
    }
    return parsed.data
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: readPromptFile('system') },
    {
      role: 'user',
      content: `${readPromptFile(options.action)}\n\n${options.context}\n\nReturn one JSON object and nothing else.`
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

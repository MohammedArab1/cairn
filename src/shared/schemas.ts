import { z } from 'zod'

export const settingsSchema = z.object({
  provider: z.enum(['opencode-go', 'openai-compatible', 'mock']),
  baseUrl: z.url(),
  model: z.string().min(1).max(200),
  streaming: z.boolean(),
  explanationStyle: z.enum(['examples-first', 'theory-first']),
  correctionTone: z.enum(['gentle', 'direct']),
  defaultSessionMinutes: z.number().int().min(5).max(240)
})

export const apiKeySchema = z.string().trim().min(8).max(500)

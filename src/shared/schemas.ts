import { z } from 'zod'

export const settingsSchema = z.object({
  provider: z.enum(['opencode-go', 'openai-compatible', 'mock']),
  baseUrl: z.url(),
  model: z.string().min(1).max(200),
  streaming: z.boolean(),
  explanationStyle: z.enum(['examples-first', 'theory-first']),
  correctionTone: z.enum(['gentle', 'direct']),
  defaultSessionMinutes: z.number().int().min(5).max(240),
  searchEnabled: z.boolean().default(true),
  searchBackend: z.enum(['sources', 'searxng']).default('sources'),
  searchSources: z
    .array(
      z.enum([
        'wikipedia',
        'openalex',
        'crossref',
        'arxiv',
        'github',
        'stackexchange',
        'internetarchive',
        'openlibrary'
      ])
    )
    .max(8)
    .default(['wikipedia', 'openalex', 'github', 'stackexchange']),
  searxngUrl: z.string().trim().max(2000).default('http://127.0.0.1:8080'),
  searchRelevanceCheck: z.boolean().default(true),
  searchContactEmail: z.string().trim().max(200).default('')
})

export const apiKeySchema = z.string().trim().min(8).max(500)

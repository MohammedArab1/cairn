import { randomUUID } from 'crypto'
import { z } from 'zod'
import type { SearchSource } from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { createProvider } from '../ai/factory'
import type { Provider } from '../ai/provider'
import { runJsonAction } from '../ai/runAction'
import { resolveEffectiveSettings } from '../ai/settings'

const relevanceSchema = z.object({
  relevant: z.array(z.coerce.number().int().min(1).max(50)).max(50)
})

export async function filterRelevantSources(
  settings: Settings,
  context: string,
  sources: SearchSource[],
  providerOverride?: Provider
): Promise<SearchSource[]> {
  if (sources.length === 0) return []

  try {
    const effective = resolveEffectiveSettings(settings)
    const provider =
      providerOverride ??
      (await createProvider(effective, {
        requireKey: true,
        sessionId: randomUUID()
      }))

    const candidates = sources
      .map(
        (source, index) =>
          `[${index + 1}] ${source.title}\n${source.url}\n${source.snippet}`
      )
      .join('\n\n')

    const result = await runJsonAction({
      provider,
      settings: effective,
      action: 'source-relevance',
      context: [
        '# Lesson context',
        context.slice(0, 4000),
        '# Candidate sources',
        candidates,
        '# Task',
        'Return the numbers of sources that are directly useful for teaching this step.'
      ].join('\n\n'),
      schema: relevanceSchema,
      maxTokens: 700,
      mock: () => ({
        relevant: sources.map((_, index) => index + 1)
      })
    })

    const keep = new Set(result.relevant)
    return sources.filter((_, index) => keep.has(index + 1))
  } catch {
    // Relevance checking is a quality filter, not a hard dependency.
    return sources
  }
}

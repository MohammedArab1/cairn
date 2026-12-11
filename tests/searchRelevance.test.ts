import { describe, expect, it, vi } from 'vitest'
import type { SearchSource } from '../src/shared/learning'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import type { Provider } from '../src/main/ai/provider'
import { filterRelevantSources } from '../src/main/search/relevance'

vi.mock('../src/main/prompts', () => ({
  readPromptFile: () => 'source relevance prompt'
}))

const SOURCE = (id: string, title: string): SearchSource => ({
  id,
  source: 'searxng',
  title,
  url: `https://example.com/${id}`,
  snippet: `${title} snippet`,
  publishedAt: null,
  engine: 'google'
})

function providerWith(text: string): Provider {
  return {
    kind: 'openai-compatible',
    listModels: async () => [],
    chat: async () => ({ text }),
    streamChat: async () => ({ text })
  } as unknown as Provider
}

describe('source relevance check', () => {
  it('keeps only the sources the model selects', async () => {
    const sources = [
      SOURCE('a', 'Historical criticism and Islam'),
      SOURCE('b', 'America Tells Itself a New Story')
    ]

    const kept = await filterRelevantSources(
      { ...DEFAULT_SETTINGS, provider: 'openai-compatible' },
      'Topic: How modern academic scholarship argues\nDiscussion: Muslim friend and historical criticism',
      sources,
      providerWith('{"relevant":[1]}')
    )

    expect(kept.map((source) => source.id)).toEqual(['a'])
  })

  it('returns no sources when the model rejects all candidates', async () => {
    const kept = await filterRelevantSources(
      { ...DEFAULT_SETTINGS, provider: 'openai-compatible' },
      'Topic: How modern academic scholarship argues',
      [SOURCE('a', 'Generic academic writing guide')],
      providerWith('{"relevant":[]}')
    )

    expect(kept).toHaveLength(0)
  })

  it('falls back to the lexical sources when the check fails', async () => {
    const sources = [SOURCE('a', 'A source')]
    const kept = await filterRelevantSources(
      { ...DEFAULT_SETTINGS, provider: 'openai-compatible' },
      'Topic: Test',
      sources,
      providerWith('not json')
    )

    expect(kept).toHaveLength(1)
  })
})

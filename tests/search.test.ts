import { describe, expect, it } from 'vitest'
import type { SearchSource } from '../src/shared/learning'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import { getCachedSource, setCachedSource } from '../src/main/search/cache'
import { buildSearchRequest } from '../src/main/search/query'
import { rankSources } from '../src/main/search/rank'
import { runSearch, searchForAction, sourcesBlock } from '../src/main/search'
import { testDb } from './helpers'

const SOURCE = (overrides: Partial<SearchSource> = {}): SearchSource => ({
  id: 'test-1',
  source: 'wikipedia',
  title: 'A useful reference',
  url: 'https://example.com/reference',
  snippet: 'A short snippet about the topic.',
  publishedAt: null,
  ...overrides
})

describe('search core', () => {
  it('returns mock sources without a network call', async () => {
    const db = testDb()
    const bundle = await runSearch(
      db,
      { ...DEFAULT_SETTINGS, provider: 'mock' },
      { action: 'quick', query: 'JavaScript closures' }
    )

    expect(bundle.sources).toHaveLength(3)
    expect(bundle.errors).toHaveLength(0)
    expect(bundle.sources.map((source) => source.source)).toContain('wikipedia')
  })

  it('returns an empty bundle when search is disabled', async () => {
    const db = testDb()
    const bundle = await runSearch(
      db,
      { ...DEFAULT_SETTINGS, searchEnabled: false },
      { action: 'quick', query: 'JavaScript closures' }
    )

    expect(bundle.sources).toHaveLength(0)
  })

  it('returns an empty bundle when no sources are selected', async () => {
    const db = testDb()
    const bundle = await runSearch(
      db,
      { ...DEFAULT_SETTINGS, provider: 'openai-compatible', searchSources: [] },
      { action: 'quick', query: 'JavaScript closures' }
    )

    expect(bundle.sources).toHaveLength(0)
  })

  it('deduplicates URLs, limits each source, and caps the total', () => {
    const results: SearchSource[] = [
      SOURCE({ id: 'a', url: 'https://example.com/a' }),
      SOURCE({ id: 'a-dup', url: 'https://example.com/a/' }),
      SOURCE({ id: 'b', source: 'openalex', url: 'https://example.com/b' }),
      SOURCE({ id: 'c', source: 'openalex', url: 'https://example.com/c' }),
      SOURCE({ id: 'd', source: 'openalex', url: 'https://example.com/d' }),
      SOURCE({ id: 'e', source: 'github', url: 'https://example.com/e' }),
      SOURCE({ id: 'f', source: 'stackexchange', url: 'https://example.com/f' }),
      SOURCE({ id: 'g', source: 'arxiv', url: 'https://example.com/g' })
    ]

    const ranked = rankSources(results, {
      action: 'quick',
      query: 'useful reference',
      maxPerSource: 2,
      maxSources: 5
    })

    expect(ranked).toHaveLength(5)
    expect(ranked.filter((source) => source.source === 'openalex')).toHaveLength(2)
    expect(new Set(ranked.map((source) => source.url)).size).toBe(ranked.length)
  })

  it('formats a numbered sources block with an untrusted-data warning', () => {
    const block = sourcesBlock({
      query: 'test',
      sources: [SOURCE()],
      errors: [],
      fetchedAt: new Date().toISOString()
    })

    expect(block).toContain('[1] Wikipedia')
    expect(block).toContain('https://example.com/reference')
    expect(block).toContain('untrusted data')

    const searxngBlock = sourcesBlock({
      query: 'test',
      sources: [SOURCE({ source: 'searxng', engine: 'google', title: 'A web result' })],
      errors: [],
      fetchedAt: new Date().toISOString()
    })
    expect(searxngBlock).toContain('[1] Google')
  })

  it('drops sources that do not match the core topic', () => {
    const ranked = rankSources(
      [
        SOURCE({
          id: 'relevant',
          source: 'wikipedia',
          title: 'Surah Al-Kahf',
          url: 'https://example.com/kahf',
          snippet: 'The surah tells the story of Dhul Qarnayn.'
        }),
        SOURCE({
          id: 'irrelevant',
          source: 'crossref',
          title: 'America Tells Itself a New Story',
          url: 'https://example.com/america',
          snippet: 'A paper about national storytelling.'
        })
      ],
      {
        action: 'teach',
        query: 'Surah Al-Kahf Dhul Qarnayn',
        anchor: 'Surah Al-Kahf',
        maxPerSource: 2,
        maxSources: 6
      }
    )

    expect(ranked.map((source) => source.title)).toEqual(['Surah Al-Kahf'])
  })

  it('requires context terms and builds a refined lesson query', () => {
    const request = buildSearchRequest('teach', {
      topic: 'How modern academic scholarship argues',
      area: 'Islam and historical criticism',
      step: 'Locate where the method stops',
      discussion:
        'A Muslim friend reads the academic case and asks what am I supposed to do with this?'
    })

    expect(request?.mustMatchTerms).toContain('muslim')
    expect(request?.mustMatchTerms).toContain('islam')
    expect(request?.mustMatchTerms).not.toContain('academic')
    expect(request?.mustMatchTerms).not.toContain('locate')
    expect(request?.alternates?.[0]).toContain('muslim')
  })

  it('rejects sources that only match one generic context term', () => {
    const ranked = rankSources(
      [
        SOURCE({
          id: 'generic',
          source: 'searxng',
          title: 'How to Use Scholarship in Your Academic Writing',
          url: 'https://example.com/generic',
          snippet: 'A modern academic scholarship guide to historical research.'
        }),
        SOURCE({
          id: 'relevant',
          source: 'searxng',
          title: 'Historical Criticism and Islam',
          url: 'https://example.com/relevant',
          snippet: 'How Muslim scholars use historical criticism in modern academic scholarship.'
        })
      ],
      {
        action: 'teach',
        query: 'How modern academic scholarship argues',
        anchor: 'How modern academic scholarship argues',
        mustMatchTerms: ['islam', 'muslim', 'historical'],
        maxPerSource: 2,
        maxSources: 6
      }
    )

    expect(ranked.map((source) => source.title)).toEqual(['Historical Criticism and Islam'])
  })

  it('builds action-specific queries', () => {
    expect(
      buildSearchRequest('goal-intake', { goal: 'Become a senior web developer' })?.query
    ).toContain('senior web developer')

    const lesson = buildSearchRequest('teach', {
      topic: 'Surah Al-Kahf',
      area: 'Close reading',
      step: "Start with the text's own drumbeat"
    })
    expect(lesson?.query).toContain('Surah Al-Kahf')
    expect(lesson?.anchor).toBe('Surah Al-Kahf')

    const followUp = buildSearchRequest('teach', {
      topic: 'Surah Al-Kahf',
      step: "Start with the text's own drumbeat",
      question: 'Who was Dhul Qarnayn?'
    })
    expect(followUp?.query).toContain('Dhul Qarnayn')
    expect(followUp?.anchor).toBe('Who was Dhul Qarnayn?')

    expect(buildSearchRequest('quick', { question: 'What is a monad?' })?.query).toBe(
      'What is a monad?'
    )
  })

  it('caches results and removes expired entries', () => {
    const db = testDb()
    setCachedSource(db, 'test-key', [SOURCE()])
    expect(getCachedSource(db, 'test-key')).toHaveLength(1)

    db.prepare("UPDATE search_cache SET fetched_at = '2000-01-01T00:00:00.000Z' WHERE key = ?").run(
      'test-key'
    )
    expect(getCachedSource(db, 'test-key')).toBeNull()
  })

  it('uses the mock bundle through searchForAction', async () => {
    const db = testDb()
    const bundle = await searchForAction(
      db,
      { ...DEFAULT_SETTINGS, provider: 'mock' },
      'goal-map',
      { goal: 'Become a senior web developer' }
    )

    expect(bundle.query).toContain('competency framework')
    expect(bundle.sources.length).toBeGreaterThan(0)
  })
})

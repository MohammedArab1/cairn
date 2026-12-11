import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import { runSearch } from '../src/main/search'
import { searchSearxng } from '../src/main/search/searxng'
import type { AdapterContext } from '../src/main/search/types'
import { testDb } from './helpers'

function context(overrides: Partial<AdapterContext> = {}): AdapterContext {
  return {
    query: 'Surah Al-Kahf',
    keywords: 'surah al-kahf',
    limit: 2,
    contactEmail: '',
    githubToken: null,
    stackExchangeKey: null,
    userAgent: 'Cairn/test',
    ...overrides
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SearXNG backend', () => {
  it('maps JSON results and keeps the engine name', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return jsonResponse({
          results: [
            {
              url: 'https://en.wikipedia.org/wiki/Al-Kahf',
              title: 'Al-Kahf',
              content: 'The <strong>eighteenth</strong> chapter of the Quran.',
              engine: 'wikipedia',
              publishedDate: '2024-01-01T00:00:00Z'
            }
          ]
        })
      })
    )

    const results = await searchSearxng('http://127.0.0.1:8080', context())
    expect(results).toHaveLength(1)
    expect(results[0]?.source).toBe('searxng')
    expect(results[0]?.title).toBe('Al-Kahf')
    expect(results[0]?.snippet).not.toContain('<strong>')
    expect(results[0]?.engine).toBe('wikipedia')
    expect(results[0]?.publishedAt).toBe('2024-01-01')
  })

  it('requests the JSON endpoint under the configured base path', async () => {
    const fetchMock = vi.fn(async (_url: string | URL) =>
      jsonResponse({ results: [] })
    )
    vi.stubGlobal('fetch', fetchMock)

    await searchSearxng('http://localhost:8080/searxng', context())

    const requested = String(fetchMock.mock.calls[0]?.[0])
    expect(requested).toContain('http://localhost:8080/searxng/search?')
    expect(requested).toContain('q=Surah+Al-Kahf')
    expect(requested).toContain('format=json')
  })

  it('uses the SearXNG backend in runSearch and filters unrelated results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          results: [
            {
              url: 'https://example.com/kahf',
              title: 'Surah Al-Kahf',
              content: 'A close reading of Surah Al-Kahf.',
              engine: 'google'
            },
            {
              url: 'https://example.com/irrelevant',
              title: 'America Tells Itself a New Story',
              content: 'A paper about national storytelling.',
              engine: 'google'
            }
          ]
        })
      )
    )

    const bundle = await runSearch(
      testDb(),
      {
        ...DEFAULT_SETTINGS,
        provider: 'openai-compatible',
        searchBackend: 'searxng',
        searxngUrl: 'http://127.0.0.1:8080'
      },
      {
        action: 'teach',
        query: 'Surah Al-Kahf',
        anchor: 'Surah Al-Kahf',
        force: true
      }
    )

    expect(bundle.errors).toHaveLength(0)
    expect(bundle.sources).toHaveLength(1)
    expect(bundle.sources[0]?.title).toBe('Surah Al-Kahf')
    expect(bundle.sources[0]?.engine).toBe('google')
  })

  it('returns a useful error when the URL is missing', async () => {
    const bundle = await runSearch(
      testDb(),
      {
        ...DEFAULT_SETTINGS,
        provider: 'openai-compatible',
        searchBackend: 'searxng',
        searxngUrl: ''
      },
      { action: 'quick', query: 'test', force: true }
    )

    expect(bundle.sources).toHaveLength(0)
    expect(bundle.errors.join(' ')).toContain('add your SearXNG URL')
  })

  it('explains how to fix a disabled JSON API', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('forbidden', { status: 403 })))

    await expect(
      searchSearxng('http://127.0.0.1:8080', context())
    ).rejects.toThrow('Enable JSON')
  })
})

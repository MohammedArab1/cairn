import { afterEach, describe, expect, it, vi } from 'vitest'
import { githubAdapter } from '../src/main/search/adapters/github'
import { openAlexAdapter } from '../src/main/search/adapters/openalex'
import { stackExchangeAdapter } from '../src/main/search/adapters/stackexchange'
import { wikipediaAdapter } from '../src/main/search/adapters/wikipedia'
import type { AdapterContext } from '../src/main/search/types'

function context(overrides: Partial<AdapterContext> = {}): AdapterContext {
  return {
    query: 'monad functional programming',
    keywords: 'monad functional programming',
    limit: 2,
    contactEmail: '',
    githubToken: null,
    stackExchangeKey: null,
    userAgent: 'Cairn/test',
    ...overrides
  }
}

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('search adapters', () => {
  it('parses Wikipedia search results and strips HTML', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          query: {
            search: [
              {
                title: 'Monad (functional programming)',
                snippet: 'In <span class="searchmatch">functional programming</span>, a monad is…'
              }
            ]
          }
        })
      )
    )

    const results = await wikipediaAdapter.search(context())
    expect(results).toHaveLength(1)
    expect(results[0]?.title).toBe('Monad (functional programming)')
    expect(results[0]?.url).toContain('en.wikipedia.org/wiki/Monad')
    expect(results[0]?.snippet).not.toContain('<span')
  })

  it('parses OpenAlex works and reconstructs the abstract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          results: [
            {
              id: 'https://openalex.org/W1',
              title: 'A paper about monads',
              publication_year: 2024,
              authorships: [{ author: { display_name: 'Ada Lovelace' } }],
              primary_location: { landing_page_url: 'https://example.com/paper' },
              abstract_inverted_index: { Monads: [0], compose: [1], computations: [2] }
            }
          ]
        })
      )
    )

    const results = await openAlexAdapter.search(context())
    expect(results).toHaveLength(1)
    expect(results[0]?.title).toBe('A paper about monads')
    expect(results[0]?.snippet).toContain('Monads compose computations')
    expect(results[0]?.publishedAt).toBe('2024')
  })

  it('parses GitHub repositories', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          items: [
            {
              full_name: 'example/monads',
              html_url: 'https://github.com/example/monads',
              description: 'Small monad examples',
              stargazers_count: 1234,
              language: 'TypeScript',
              pushed_at: '2026-01-01T00:00:00.000Z'
            }
          ]
        })
      )
    )

    const results = await githubAdapter.search(context())
    expect(results).toHaveLength(1)
    expect(results[0]?.title).toBe('example/monads')
    expect(results[0]?.snippet).toContain('1,234 stars')
    expect(results[0]?.snippet).toContain('TypeScript')
  })

  it('parses Stack Exchange questions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          items: [
            {
              title: 'What is a monad?',
              link: 'https://stackoverflow.com/questions/1',
              body: '<p>A monad is a <strong>structure</strong>.</p>',
              score: 42,
              is_answered: true,
              creation_date: 1700000000
            }
          ]
        })
      )
    )

    const results = await stackExchangeAdapter.search(context())
    expect(results).toHaveLength(1)
    expect(results[0]?.title).toBe('What is a monad?')
    expect(results[0]?.snippet).toContain('42 score')
    expect(results[0]?.snippet).not.toContain('<p>')
  })
})

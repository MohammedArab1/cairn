import type { SearchBundle, SearchSource } from '../../shared/learning'
import type { SearchRequest } from './types'

export function mockSearch(request: SearchRequest): SearchBundle {
  const query = request.query.trim()
  const sources: SearchSource[] = [
    {
      id: 'wikipedia-mock',
      source: 'wikipedia',
      title: `Overview of ${query}`,
      url: 'https://en.wikipedia.org/wiki/Example',
      snippet:
        'A fixture reference source used for local development. It gives a short, stable explanation so the interface can be tested without a network call.',
      publishedAt: null
    },
    {
      id: 'openalex-mock',
      source: 'openalex',
      title: `Research on ${query}`,
      url: 'https://openalex.org/works/example',
      snippet:
        'A fixture academic source used for local development. It represents a paper or review that would normally come from OpenAlex.',
      publishedAt: '2024'
    },
    {
      id: 'github-mock',
      source: 'github',
      title: `Code examples for ${query}`,
      url: 'https://github.com/example/repository',
      snippet:
        'A fixture repository used for local development. It represents code, documentation, and examples from GitHub.',
      publishedAt: null
    }
  ]

  return {
    query,
    sources,
    errors: [],
    fetchedAt: new Date().toISOString()
  }
}

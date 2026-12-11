import type { SearchSource } from '../../../shared/learning'
import { stripHtml, truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson, sourceHeaders } from './http'

interface WikipediaResponse {
  query?: {
    search?: Array<{
      title?: string
      snippet?: string
    }>
  }
}

export const wikipediaAdapter: SearchAdapter = {
  id: 'wikipedia',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://en.wikipedia.org/w/api.php')
    url.searchParams.set('action', 'query')
    url.searchParams.set('list', 'search')
    url.searchParams.set('srsearch', context.query)
    url.searchParams.set('srlimit', String(context.limit))
    url.searchParams.set('srprop', 'snippet')
    url.searchParams.set('format', 'json')
    url.searchParams.set('origin', '*')

    const payload = await fetchJson<WikipediaResponse>(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent })
    )

    return (payload.query?.search ?? [])
      .map((item, index): SearchSource | null => {
        const title = item.title?.trim() ?? ''
        if (!title) return null
        return {
          id: `wikipedia-${index}`,
          source: 'wikipedia' as const,
          title,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
          snippet: truncate(stripHtml(item.snippet ?? '')),
          publishedAt: null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

import type { SearchSource } from '../../../shared/learning'
import { truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson, sourceHeaders } from './http'

interface OpenLibraryDoc {
  key?: string
  title?: string
  author_name?: string[]
  first_publish_year?: number
}

interface OpenLibraryResponse {
  docs?: OpenLibraryDoc[]
}

export const openLibraryAdapter: SearchAdapter = {
  id: 'openlibrary',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://openlibrary.org/search.json')
    url.searchParams.set('q', context.query)
    url.searchParams.set('limit', String(context.limit))

    const payload = await fetchJson<OpenLibraryResponse>(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent })
    )

    return (payload.docs ?? [])
      .map((doc, index): SearchSource | null => {
        const title = doc.title?.trim() ?? ''
        const key = doc.key?.trim() ?? ''
        if (!title || !key) return null

        const authors = (doc.author_name ?? []).slice(0, 3).join(', ')
        const snippet = [authors, doc.first_publish_year ? String(doc.first_publish_year) : '']
          .filter(Boolean)
          .join(' · ')

        return {
          id: `openlibrary-${index}`,
          source: 'openlibrary' as const,
          title,
          url: `https://openlibrary.org${key}`,
          snippet: truncate(snippet),
          publishedAt: doc.first_publish_year ? String(doc.first_publish_year) : null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

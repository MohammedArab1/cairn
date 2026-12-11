import type { SearchSource } from '../../../shared/learning'
import { stripHtml, truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson, sourceHeaders } from './http'

interface CrossrefItem {
  DOI?: string
  title?: string[]
  abstract?: string
  issued?: { 'date-parts'?: number[][] }
  author?: Array<{ given?: string; family?: string }>
}

interface CrossrefResponse {
  message?: { items?: CrossrefItem[] }
}

export const crossrefAdapter: SearchAdapter = {
  id: 'crossref',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://api.crossref.org/works')
    url.searchParams.set('query', context.keywords || context.query)
    url.searchParams.set('rows', String(context.limit))
    url.searchParams.set('select', 'DOI,title,abstract,issued,author')
    if (context.contactEmail) url.searchParams.set('mailto', context.contactEmail)

    const payload = await fetchJson<CrossrefResponse>(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent })
    )

    return (payload.message?.items ?? [])
      .map((item, index): SearchSource | null => {
        const title = item.title?.[0]?.trim() ?? ''
        if (!title || !item.DOI) return null

        const year = item.issued?.['date-parts']?.[0]?.[0]
        const authors = (item.author ?? [])
          .map((author) => [author.given, author.family].filter(Boolean).join(' '))
          .filter(Boolean)
          .slice(0, 3)
          .join(', ')
        const snippet =
          stripHtml(item.abstract ?? '') ||
          [authors, year ? String(year) : ''].filter(Boolean).join(' · ')

        return {
          id: `crossref-${index}`,
          source: 'crossref' as const,
          title,
          url: `https://doi.org/${item.DOI}`,
          snippet: truncate(snippet),
          publishedAt: year ? String(year) : null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

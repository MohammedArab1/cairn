import type { SearchSource } from '../../../shared/learning'
import { stripHtml, truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson, sourceHeaders } from './http'

interface StackExchangeItem {
  title?: string
  link?: string
  body?: string
  score?: number
  is_answered?: boolean
  creation_date?: number
}

interface StackExchangeResponse {
  items?: StackExchangeItem[]
}

export const stackExchangeAdapter: SearchAdapter = {
  id: 'stackexchange',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://api.stackexchange.com/2.3/search/advanced')
    url.searchParams.set('order', 'desc')
    url.searchParams.set('sort', 'relevance')
    url.searchParams.set('q', context.keywords || context.query)
    url.searchParams.set('site', 'stackoverflow')
    url.searchParams.set('pagesize', String(context.limit))
    url.searchParams.set('filter', 'withbody')
    if (context.stackExchangeKey) url.searchParams.set('key', context.stackExchangeKey)

    const payload = await fetchJson<StackExchangeResponse>(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent })
    )

    return (payload.items ?? [])
      .map((item, index): SearchSource | null => {
        const title = stripHtml(item.title ?? '')
        const link = item.link?.trim() ?? ''
        if (!title || !link) return null

        const meta = [
          typeof item.score === 'number' ? `${item.score} score` : '',
          item.is_answered ? 'answered' : ''
        ]
          .filter(Boolean)
          .join(' · ')
        const body = stripHtml(item.body ?? '')
        const snippet = [meta, body].filter(Boolean).join(' · ')

        return {
          id: `stackexchange-${index}`,
          source: 'stackexchange' as const,
          title,
          url: link,
          snippet: truncate(snippet),
          publishedAt: item.creation_date
            ? new Date(item.creation_date * 1000).toISOString()
            : null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

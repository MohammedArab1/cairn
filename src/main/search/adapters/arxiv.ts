import type { SearchSource } from '../../../shared/learning'
import { stripHtml, truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchText, sourceHeaders } from './http'

function tag(block: string, name: string): string {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))
  return match?.[1] ? stripHtml(match[1]) : ''
}

export const arxivAdapter: SearchAdapter = {
  id: 'arxiv',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://export.arxiv.org/api/query')
    url.searchParams.set('search_query', `all:${context.keywords || context.query}`)
    url.searchParams.set('start', '0')
    url.searchParams.set('max_results', String(context.limit))

    const body = await fetchText(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent, accept: 'application/atom+xml' })
    )

    const entries = [...body.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)]

    return entries
      .map((entry, index): SearchSource | null => {
        const content = entry[1] ?? ''
        const title = tag(content, 'title')
        const id = tag(content, 'id')
        if (!title || !id) return null

        return {
          id: `arxiv-${index}`,
          source: 'arxiv' as const,
          title,
          url: id.replace(/^http:/, 'https:'),
          snippet: truncate(tag(content, 'summary')),
          publishedAt: tag(content, 'published') || null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

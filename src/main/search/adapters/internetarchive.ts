import type { SearchSource } from '../../../shared/learning'
import { truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson, sourceHeaders } from './http'

interface ArchiveDoc {
  identifier?: string
  title?: string | string[]
  description?: string | string[]
  year?: string | number
}

interface ArchiveResponse {
  response?: { docs?: ArchiveDoc[] }
}

function asText(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value.join(' ')
  return value ?? ''
}

export const internetArchiveAdapter: SearchAdapter = {
  id: 'internetarchive',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://archive.org/advancedsearch.php')
    url.searchParams.set('q', context.query)
    url.searchParams.append('fl[]', 'identifier')
    url.searchParams.append('fl[]', 'title')
    url.searchParams.append('fl[]', 'description')
    url.searchParams.append('fl[]', 'year')
    url.searchParams.set('rows', String(context.limit))
    url.searchParams.set('output', 'json')

    const payload = await fetchJson<ArchiveResponse>(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent })
    )

    return (payload.response?.docs ?? [])
      .map((doc, index): SearchSource | null => {
        const identifier = doc.identifier?.trim() ?? ''
        const title = asText(doc.title).trim()
        if (!identifier || !title) return null

        return {
          id: `internetarchive-${index}`,
          source: 'internetarchive' as const,
          title,
          url: `https://archive.org/details/${encodeURIComponent(identifier)}`,
          snippet: truncate(asText(doc.description)),
          publishedAt: doc.year ? String(doc.year) : null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

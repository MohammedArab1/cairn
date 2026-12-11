import type { SearchSource } from '../../../shared/learning'
import { truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson, sourceHeaders } from './http'

interface OpenAlexWork {
  id?: string
  doi?: string | null
  title?: string | null
  publication_year?: number | null
  authorships?: Array<{ author?: { display_name?: string } }>
  primary_location?: {
    landing_page_url?: string | null
    source?: { display_name?: string | null }
  } | null
  abstract_inverted_index?: Record<string, number[]> | null
}

interface OpenAlexResponse {
  results?: OpenAlexWork[]
}

function abstractText(index: Record<string, number[]> | null | undefined): string {
  if (!index) return ''
  const words: Array<[number, string]> = []
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words.push([position, word])
  }
  words.sort((a, b) => a[0] - b[0])
  return words.map(([, word]) => word).join(' ')
}

export const openAlexAdapter: SearchAdapter = {
  id: 'openalex',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://api.openalex.org/works')
    url.searchParams.set('search', context.keywords || context.query)
    url.searchParams.set('per-page', String(context.limit))
    url.searchParams.set(
      'select',
      'id,doi,title,publication_year,authorships,primary_location,abstract_inverted_index'
    )
    if (context.contactEmail) url.searchParams.set('mailto', context.contactEmail)

    const payload = await fetchJson<OpenAlexResponse>(
      url.toString(),
      sourceHeaders({ userAgent: context.userAgent })
    )

    return (payload.results ?? [])
      .map((work, index): SearchSource | null => {
        const title = work.title?.trim() ?? ''
        if (!title) return null

        const doi = work.doi?.replace(/^https?:\/\/doi\.org\//, '') ?? ''
        const link =
          (doi ? `https://doi.org/${doi}` : '') ||
          work.primary_location?.landing_page_url ||
          work.id ||
          ''
        if (!link) return null

        const authors = (work.authorships ?? [])
          .map((authorship) => authorship.author?.display_name)
          .filter((name): name is string => Boolean(name))
          .slice(0, 3)
          .join(', ')
        const venue = work.primary_location?.source?.display_name ?? ''
        const abstract = abstractText(work.abstract_inverted_index)
        const snippet =
          abstract ||
          [authors, venue, work.publication_year ? String(work.publication_year) : '']
            .filter(Boolean)
            .join(' · ')

        return {
          id: `openalex-${index}`,
          source: 'openalex' as const,
          title,
          url: link,
          snippet: truncate(snippet),
          publishedAt: work.publication_year ? String(work.publication_year) : null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

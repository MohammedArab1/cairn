import type { SearchSource } from '../../shared/learning'
import { fetchJson } from './adapters/http'
import { stripHtml, truncate } from './text'
import type { AdapterContext } from './types'

interface SearxngResult {
  url?: string
  title?: string
  content?: string
  engine?: string
  engines?: string[]
  publishedDate?: string | null
}

interface SearxngResponse {
  results?: SearxngResult[]
  unresponsive_engines?: Array<[string, string]>
}

function friendlyError(error: unknown, baseUrl: string): Error {
  const message = error instanceof Error ? error.message : String(error)

  if (/HTTP 40[13]/.test(message)) {
    return new Error(
      'SearXNG rejected the request. Enable JSON in searxng/settings.yml under search.formats (add "json").'
    )
  }

  if (/HTTP 404/.test(message)) {
    return new Error(`SearXNG was not found at ${baseUrl}. Check the URL and base path.`)
  }

  if (/fetch failed|ECONNREFUSED|ENOTFOUND|timed out/i.test(message)) {
    return new Error(`Could not reach SearXNG at ${baseUrl}. Is the instance running?`)
  }

  return error instanceof Error ? error : new Error(message)
}

function searchUrl(baseUrl: string, query: string): URL {
  const trimmed = baseUrl.trim()
  if (!trimmed) throw new Error('Add your SearXNG URL in Settings.')

  let base: URL
  try {
    base = new URL(trimmed)
  } catch {
    throw new Error('The SearXNG URL is not valid. Use a URL such as http://127.0.0.1:8080.')
  }

  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error('The SearXNG URL must use http:// or https://.')
  }

  const path = base.pathname.replace(/\/+$/, '')
  base.pathname = path.endsWith('/search') ? path : `${path}/search`
  base.search = ''
  base.hash = ''
  base.searchParams.set('q', query)
  base.searchParams.set('format', 'json')
  base.searchParams.set('categories', 'general')
  base.searchParams.set('pageno', '1')
  base.searchParams.set('safesearch', '1')
  return base
}

export async function searchSearxng(
  baseUrl: string,
  context: AdapterContext
): Promise<SearchSource[]> {
  const url = searchUrl(baseUrl, context.query)

  let payload: SearxngResponse
  try {
    payload = await fetchJson<SearxngResponse>(
      url.toString(),
      {
        'User-Agent': context.userAgent,
        Accept: 'application/json'
      },
      7000
    )
  } catch (error) {
    throw friendlyError(error, baseUrl)
  }

  return (payload.results ?? [])
    .map((result, index): SearchSource | null => {
      const title = stripHtml(result.title ?? '').trim()
      const link = result.url?.trim() ?? ''
      if (!title || !link) return null

      const engine = stripHtml(result.engine ?? result.engines?.[0] ?? '').trim()
      return {
        id: `searxng-${index}`,
        source: 'searxng' as const,
        title,
        url: link,
        snippet: truncate(stripHtml(result.content ?? '')),
        publishedAt: result.publishedDate?.trim().slice(0, 10) || null,
        engine: engine ? engine.slice(0, 80) : null
      }
    })
    .filter((item): item is SearchSource => item !== null)
}

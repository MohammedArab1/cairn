import type { SearchSource } from '../../../shared/learning'
import { truncate } from '../text'
import type { AdapterContext, SearchAdapter } from '../types'
import { fetchJson } from './http'

interface GitHubRepository {
  full_name?: string
  html_url?: string
  description?: string | null
  stargazers_count?: number
  language?: string | null
  pushed_at?: string | null
}

interface GitHubResponse {
  items?: GitHubRepository[]
}

export const githubAdapter: SearchAdapter = {
  id: 'github',
  async search(context: AdapterContext): Promise<SearchSource[]> {
    const url = new URL('https://api.github.com/search/repositories')
    url.searchParams.set('q', context.keywords || context.query)
    url.searchParams.set('per_page', String(context.limit))
    url.searchParams.set('sort', 'stars')
    url.searchParams.set('order', 'desc')

    const headers: Record<string, string> = {
      'User-Agent': context.userAgent,
      Accept: 'application/vnd.github+json'
    }
    if (context.githubToken) headers.Authorization = `Bearer ${context.githubToken}`

    const payload = await fetchJson<GitHubResponse>(url.toString(), headers)

    return (payload.items ?? [])
      .map((repository, index): SearchSource | null => {
        const title = repository.full_name?.trim() ?? ''
        const link = repository.html_url?.trim() ?? ''
        if (!title || !link) return null

        const stars = repository.stargazers_count ?? 0
        const snippet = [
          repository.description?.trim() ?? '',
          `${stars.toLocaleString()} stars`,
          repository.language ?? ''
        ]
          .filter(Boolean)
          .join(' · ')

        return {
          id: `github-${index}`,
          source: 'github' as const,
          title,
          url: link,
          snippet: truncate(snippet),
          publishedAt: repository.pushed_at ?? null
        }
      })
      .filter((item): item is SearchSource => item !== null)
  }
}

import type { FreeSearchSourceId, SearchSource, SearchSourceId } from './learning'

export const SEARCH_SOURCE_LABELS: Record<SearchSourceId, string> = {
  wikipedia: 'Wikipedia',
  openalex: 'OpenAlex',
  crossref: 'Crossref',
  arxiv: 'arXiv',
  github: 'GitHub',
  stackexchange: 'Stack Exchange',
  internetarchive: 'Internet Archive',
  openlibrary: 'Open Library',
  searxng: 'Web'
}

export const SEARCH_SOURCE_DESCRIPTIONS: Record<SearchSourceId, string> = {
  wikipedia: 'General reference and overviews',
  openalex: 'Academic papers and authors',
  crossref: 'Paper metadata and DOIs',
  arxiv: 'STEM preprints',
  github: 'Repositories and code',
  stackexchange: 'Programming questions and answers',
  internetarchive: 'Books, media, and archived pages',
  openlibrary: 'Book metadata',
  searxng: 'General web results from your SearXNG instance'
}

export const FREE_SEARCH_SOURCE_IDS: FreeSearchSourceId[] = [
  'wikipedia',
  'openalex',
  'crossref',
  'arxiv',
  'github',
  'stackexchange',
  'internetarchive',
  'openlibrary'
]

export const DEFAULT_SEARCH_SOURCES: FreeSearchSourceId[] = [
  'wikipedia',
  'openalex',
  'github',
  'stackexchange'
]

export function searchSourceLabel(
  source: Pick<SearchSource, 'source' | 'engine'>
): string {
  const engine = source.engine?.trim()
  if (engine) return engine.charAt(0).toUpperCase() + engine.slice(1)
  return SEARCH_SOURCE_LABELS[source.source]
}

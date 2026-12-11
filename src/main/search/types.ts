import type { SearchBundle, SearchSource, SearchSourceId } from '../../shared/learning'

export type SearchAction =
  | 'goal-intake'
  | 'goal-map'
  | 'goal-plan'
  | 'teach'
  | 'quick'
  | 'quick-capture'
  | 'writeback'
  | 'diagnose'

export interface SearchRequest {
  action: SearchAction
  query: string
  keywords?: string
  /** The core topic a result must match. Falls back to `query`. */
  anchor?: string
  /** Terms that must appear in at least one result for it to count. */
  mustMatchTerms?: string[]
  /** Extra queries to try when the first pass yields too few relevant sources. */
  alternates?: string[]
  /** Stop querying variants once this many relevant sources are found. */
  minSources?: number
  /** Human-readable lesson context used by the model relevance check. */
  relevanceContext?: string
  maxPerSource?: number
  maxSources?: number
  force?: boolean
}

export interface SearchContext {
  goal?: string
  area?: string
  step?: string
  question?: string
  topic?: string
  /** Test prompt, rubric, or recent discussion text used to disambiguate. */
  discussion?: string
}

export interface AdapterContext {
  query: string
  keywords: string
  limit: number
  contactEmail: string
  githubToken: string | null
  stackExchangeKey: string | null
  userAgent: string
}

export interface SearchAdapter {
  id: SearchSourceId
  search(context: AdapterContext): Promise<SearchSource[]>
}

export interface SourceResult {
  source: SearchSourceId
  results: SearchSource[]
  error?: string
}

export function emptyBundle(query = ''): SearchBundle {
  return {
    query,
    sources: [],
    errors: [],
    fetchedAt: new Date().toISOString()
  }
}

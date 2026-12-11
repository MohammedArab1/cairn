import type { SearchSource, SearchSourceId } from '../../shared/learning'
import { normalizeUrl, overlapCount, tokenize } from './text'
import type { SearchAction, SearchRequest } from './types'

const WEIGHTS: Record<SearchAction, Partial<Record<SearchSourceId, number>>> = {
  'goal-intake': {
    openalex: 1.3,
    crossref: 1.2,
    arxiv: 1.15,
    wikipedia: 1.1,
    internetarchive: 0.9,
    openlibrary: 0.85,
    github: 0.8,
    stackexchange: 0.7
  },
  'goal-map': {
    openalex: 1.3,
    crossref: 1.2,
    arxiv: 1.15,
    wikipedia: 1.1,
    internetarchive: 0.9,
    openlibrary: 0.85,
    github: 0.8,
    stackexchange: 0.7
  },
  'goal-plan': {
    wikipedia: 1.15,
    openalex: 1.1,
    crossref: 1.05,
    arxiv: 1.05,
    github: 1,
    stackexchange: 1,
    internetarchive: 0.85,
    openlibrary: 0.85
  },
  teach: {
    wikipedia: 1.1,
    github: 1.05,
    stackexchange: 1.05,
    openalex: 0.95,
    arxiv: 0.95,
    crossref: 0.9,
    internetarchive: 0.8,
    openlibrary: 0.8
  },
  quick: {
    wikipedia: 1.1,
    github: 1.05,
    stackexchange: 1.05,
    openalex: 0.95,
    arxiv: 0.95,
    crossref: 0.9,
    internetarchive: 0.8,
    openlibrary: 0.8
  },
  'quick-capture': {
    wikipedia: 1.1,
    github: 1.05,
    stackexchange: 1.05,
    openalex: 0.95,
    arxiv: 0.95,
    crossref: 0.9,
    internetarchive: 0.8,
    openlibrary: 0.8
  },
  writeback: {
    wikipedia: 1,
    openalex: 1,
    internetarchive: 0.9,
    openlibrary: 0.9,
    github: 0.85,
    stackexchange: 0.85,
    crossref: 0.8,
    arxiv: 0.8
  },
  diagnose: {
    wikipedia: 1.1,
    openalex: 1.1,
    github: 0.9,
    stackexchange: 0.9,
    crossref: 0.9,
    arxiv: 0.9,
    internetarchive: 0.8,
    openlibrary: 0.8
  }
}

function recencyScore(publishedAt: string | null | undefined): number {
  if (!publishedAt) return 0
  const date = new Date(publishedAt)
  if (!Number.isFinite(date.getTime())) return 0
  const years = (Date.now() - date.getTime()) / (365 * 24 * 60 * 60 * 1000)
  if (years <= 2) return 0.12
  if (years <= 5) return 0.06
  return 0.02
}

export function rankSources(
  results: SearchSource[],
  request: SearchRequest
): SearchSource[] {
  const anchorTokens = tokenize(request.anchor ?? request.query)
  const queryTokens = tokenize(request.query)
  const keywordTokens = tokenize(request.keywords ?? '')
  const mustMatchTerms = [...new Set(request.mustMatchTerms ?? [])]
  const requiredAnchorHits = anchorTokens.length > 0 ? 1 : 0
  const requiredMustHits = mustMatchTerms.length >= 3 ? 2 : mustMatchTerms.length > 0 ? 1 : 0
  const weights = WEIGHTS[request.action]
  const seen = new Set<string>()
  const scored: Array<{ source: SearchSource; score: number }> = []

  for (const source of results) {
    const key = normalizeUrl(source.url)
    if (!key || seen.has(key)) continue
    seen.add(key)

    const text = `${source.title} ${source.snippet}`
    const anchorHits = overlapCount(text, anchorTokens)
    if (anchorTokens.length > 0 && anchorHits < requiredAnchorHits) continue

    const queryHits = overlapCount(text, queryTokens)
    if (anchorTokens.length === 0 && queryHits === 0) continue

    const mustHits = overlapCount(text, mustMatchTerms)
    if (mustMatchTerms.length > 0 && mustHits < requiredMustHits) continue

    const keywordHits = overlapCount(text, keywordTokens)
    const score =
      mustHits * 2 +
      anchorHits * 1.5 +
      queryHits * 0.5 +
      keywordHits * 0.1 +
      (weights[source.source] ?? 1) * 0.1 +
      recencyScore(source.publishedAt) * 0.05

    scored.push({ source, score })
  }

  scored.sort((a, b) => b.score - a.score)

  const perSource = new Map<SearchSourceId, number>()
  const selected: SearchSource[] = []

  for (const { source } of scored) {
    const count = perSource.get(source.source) ?? 0
    if (count >= (request.maxPerSource ?? 2)) continue

    perSource.set(source.source, count + 1)
    selected.push(source)
    if (selected.length >= (request.maxSources ?? 6)) break
  }

  return selected.map((source, index) => ({
    ...source,
    id: `${source.source}-${index}`
  }))
}

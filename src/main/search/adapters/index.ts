import type { FreeSearchSourceId } from '../../../shared/learning'
import type { SearchAdapter } from '../types'
import { arxivAdapter } from './arxiv'
import { crossrefAdapter } from './crossref'
import { githubAdapter } from './github'
import { internetArchiveAdapter } from './internetarchive'
import { openLibraryAdapter } from './openlibrary'
import { openAlexAdapter } from './openalex'
import { stackExchangeAdapter } from './stackexchange'
import { wikipediaAdapter } from './wikipedia'

export const SEARCH_ADAPTERS: Record<FreeSearchSourceId, SearchAdapter> = {
  wikipedia: wikipediaAdapter,
  openalex: openAlexAdapter,
  crossref: crossrefAdapter,
  arxiv: arxivAdapter,
  github: githubAdapter,
  stackexchange: stackExchangeAdapter,
  internetarchive: internetArchiveAdapter,
  openlibrary: openLibraryAdapter
}

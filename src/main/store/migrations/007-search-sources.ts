import type { Migration } from '../migrate'

export const migration007: Migration = {
  version: 7,
  name: 'search-sources',
  up: `
ALTER TABLE goals ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';
ALTER TABLE topics ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';
ALTER TABLE messages ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';

CREATE TABLE search_cache (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE INDEX idx_search_cache_fetched ON search_cache(fetched_at);
`
}

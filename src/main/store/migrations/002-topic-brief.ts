import type { Migration } from '../migrate'

export const migration002: Migration = {
  version: 2,
  name: 'topic-brief',
  up: `ALTER TABLE topics ADD COLUMN brief TEXT NOT NULL DEFAULT '{}';`
}

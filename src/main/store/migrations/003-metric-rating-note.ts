import type { Migration } from '../migrate'

export const migration003: Migration = {
  version: 3,
  name: 'metric-rating-note',
  up: `ALTER TABLE metrics ADD COLUMN rating_note TEXT;`
}

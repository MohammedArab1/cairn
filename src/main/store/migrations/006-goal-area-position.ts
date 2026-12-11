import type { Migration } from '../migrate'

export const migration006: Migration = {
  version: 6,
  name: 'goal-area-position',
  up: `
ALTER TABLE goal_areas ADD COLUMN position INTEGER NOT NULL DEFAULT 0;

UPDATE goal_areas
SET position = (
  SELECT COUNT(*)
  FROM goal_areas AS earlier
  WHERE earlier.goal_id = goal_areas.goal_id
    AND earlier.rowid <= goal_areas.rowid
);

CREATE INDEX idx_goal_areas_position ON goal_areas(goal_id, position);
`
}

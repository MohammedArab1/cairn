import type { Migration } from '../migrate'

export const migration005: Migration = {
  version: 5,
  name: 'mastery',
  up: `
CREATE TABLE mastery_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('unknown', 'seen', 'practiced', 'proven')),
  source TEXT NOT NULL,
  note TEXT,
  session_id TEXT,
  created_at TEXT NOT NULL
);

ALTER TABLE nodes ADD COLUMN mastery_state TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE nodes ADD COLUMN mastery_updated_at TEXT;

UPDATE nodes
SET mastery_state = 'proven',
    mastery_updated_at = COALESCE(
      last_tested_at,
      (SELECT MAX(created_at) FROM evidence WHERE evidence.node_id = nodes.id)
    )
WHERE id IN (
  SELECT node_id FROM evidence
  WHERE result = 'pass' AND kind IN ('lesson', 'review', 'placement')
);

UPDATE nodes
SET mastery_state = 'practiced',
    mastery_updated_at = COALESCE(
      last_tested_at,
      (SELECT MAX(created_at) FROM evidence WHERE evidence.node_id = nodes.id)
    )
WHERE mastery_state = 'unknown'
  AND id IN (SELECT node_id FROM evidence WHERE result = 'partial');

UPDATE nodes
SET mastery_state = 'seen',
    mastery_updated_at = COALESCE(
      last_tested_at,
      (SELECT MAX(created_at) FROM evidence WHERE evidence.node_id = nodes.id)
    )
WHERE mastery_state = 'unknown'
  AND id IN (SELECT node_id FROM evidence);

INSERT INTO mastery_events (node_id, state, source, note, created_at)
SELECT id, mastery_state, 'backfill', 'Migrated from v0.1 evidence', COALESCE(mastery_updated_at, created_at)
FROM nodes
WHERE mastery_state <> 'unknown';

CREATE INDEX idx_mastery_node ON mastery_events(node_id, created_at);
CREATE INDEX idx_mastery_state ON nodes(mastery_state);
`
}

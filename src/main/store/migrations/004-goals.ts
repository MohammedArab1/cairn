import type { Migration } from '../migrate'

export const migration004: Migration = {
  version: 4,
  name: 'goals',
  up: `
CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT 'focused' CHECK (scope IN ('focused', 'broad')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'completed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE goal_areas (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  target_level TEXT NOT NULL DEFAULT 'working' CHECK (target_level IN ('aware', 'working', 'deep')),
  current_level TEXT NOT NULL DEFAULT 'none' CHECK (current_level IN ('none', 'aware', 'working', 'deep')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'enough', 'ignored')),
  source TEXT NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'user')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE goal_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  area_id TEXT REFERENCES goal_areas(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

ALTER TABLE topics ADD COLUMN goal_id TEXT;
ALTER TABLE topics ADD COLUMN area_id TEXT;

CREATE INDEX idx_goal_areas_goal ON goal_areas(goal_id);
CREATE INDEX idx_goal_feedback_goal ON goal_feedback(goal_id, created_at);
CREATE INDEX idx_topics_goal ON topics(goal_id);
`
}

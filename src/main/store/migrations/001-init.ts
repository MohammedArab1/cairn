import type { Migration } from '../migrate'

export const migration001: Migration = {
  version: 1,
  name: 'init',
  up: `
CREATE TABLE profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT,
  preferences TEXT NOT NULL DEFAULT '{}',
  goals TEXT NOT NULL DEFAULT '[]',
  background TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE nodes (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  topic_slug TEXT NOT NULL,
  domain TEXT,
  aliases TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL CHECK (created_by IN ('ai', 'user')),
  created_at TEXT NOT NULL,
  archived_at TEXT,
  last_tested_at TEXT,
  next_review_at TEXT,
  interval_days REAL NOT NULL DEFAULT 0,
  ease REAL NOT NULL DEFAULT 2.5,
  last_result TEXT CHECK (last_result IN ('pass', 'partial', 'fail'))
);

CREATE TABLE edges (
  from_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('prereq', 'related')),
  PRIMARY KEY (from_id, to_id, kind)
);

CREATE TABLE evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('self-report', 'placement', 'lesson', 'review')),
  result TEXT NOT NULL CHECK (result IN ('pass', 'partial', 'fail')),
  note TEXT,
  session_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE topics (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  goal TEXT,
  destination TEXT,
  depth TEXT,
  session_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE steps (
  id TEXT PRIMARY KEY,
  topic_slug TEXT NOT NULL REFERENCES topics(slug) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  capability_id TEXT REFERENCES nodes(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  test_kind TEXT,
  test_prompt TEXT,
  rubric TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  topic_slug TEXT NOT NULL REFERENCES topics(slug) ON DELETE CASCADE,
  step_id TEXT REFERENCES steps(id) ON DELETE SET NULL,
  opencode_session TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  message_count INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  tokens_in INTEGER,
  tokens_out INTEGER
);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_slug TEXT,
  step_id TEXT,
  created_at TEXT NOT NULL,
  first_attempt TEXT,
  seconds INTEGER,
  rating INTEGER,
  note TEXT,
  tokens_in INTEGER,
  tokens_out INTEGER
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX idx_nodes_topic ON nodes(topic_slug);
CREATE INDEX idx_nodes_review ON nodes(next_review_at);
CREATE INDEX idx_edges_to ON edges(to_id, kind);
CREATE INDEX idx_evidence_node ON evidence(node_id, created_at);
CREATE INDEX idx_steps_topic ON steps(topic_slug, position);
CREATE INDEX idx_messages_session ON messages(session_id, id);
CREATE INDEX idx_metrics_topic ON metrics(topic_slug, created_at);
`
}

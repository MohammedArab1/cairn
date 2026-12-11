import type { Db } from './sqlite'
import { parseJson } from './json'
import type { SearchSource } from '../../shared/learning'
import type { Message, NewSession, Session } from './types'

interface SessionRow {
  id: string
  topic_slug: string
  step_id: string | null
  opencode_session: string
  started_at: string
  ended_at: string | null
  message_count: number
  summary: string | null
  tokens_in: number | null
  tokens_out: number | null
}

interface MessageRow {
  id: number
  session_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  sources: string
  created_at: string
}

function mapSession(row: unknown): Session {
  const item = row as SessionRow
  return {
    id: item.id,
    topicSlug: item.topic_slug,
    stepId: item.step_id,
    opencodeSession: item.opencode_session,
    startedAt: item.started_at,
    endedAt: item.ended_at,
    messageCount: Number(item.message_count),
    summary: item.summary,
    tokensIn: item.tokens_in === null ? null : Number(item.tokens_in),
    tokensOut: item.tokens_out === null ? null : Number(item.tokens_out)
  }
}

function mapMessage(row: unknown): Message {
  const item = row as MessageRow
  return {
    id: Number(item.id),
    sessionId: item.session_id,
    role: item.role,
    content: item.content,
    sources: parseJson<SearchSource[]>(item.sources, []),
    createdAt: item.created_at
  }
}

export function createSession(db: Db, input: NewSession): Session {
  const startedAt = input.startedAt ?? new Date().toISOString()

  db.prepare(
    `INSERT INTO sessions (id, topic_slug, step_id, opencode_session, started_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(input.id, input.topicSlug, input.stepId ?? null, input.opencodeSession, startedAt)

  return getSession(db, input.id) as Session
}

export function getSession(db: Db, id: string): Session | null {
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id)
  return row ? mapSession(row) : null
}

export function listSessions(db: Db, topicSlug?: string): Session[] {
  const rows = topicSlug
    ? db.prepare('SELECT * FROM sessions WHERE topic_slug = ? ORDER BY started_at DESC').all(topicSlug)
    : db.prepare('SELECT * FROM sessions ORDER BY started_at DESC').all()
  return rows.map(mapSession)
}

export function endSession(
  db: Db,
  id: string,
  input: { summary?: string | null; tokensIn?: number | null; tokensOut?: number | null } = {}
): void {
  db.prepare(
    `UPDATE sessions
     SET ended_at = ?, summary = ?, tokens_in = ?, tokens_out = ?
     WHERE id = ?`
  ).run(
    new Date().toISOString(),
    input.summary ?? null,
    input.tokensIn ?? null,
    input.tokensOut ?? null,
    id
  )
}

export function appendMessage(
  db: Db,
  input: {
    sessionId: string
    role: 'user' | 'assistant' | 'system'
    content: string
    sources?: SearchSource[]
    createdAt?: string
  }
): Message {
  const createdAt = input.createdAt ?? new Date().toISOString()

  db.exec('BEGIN IMMEDIATE')
  try {
    const inserted = db
      .prepare(
        `INSERT INTO messages (session_id, role, content, sources, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        input.sessionId,
        input.role,
        input.content,
        JSON.stringify(input.sources ?? []),
        createdAt
      )

    db.prepare('UPDATE sessions SET message_count = message_count + 1 WHERE id = ?').run(
      input.sessionId
    )

    db.exec('COMMIT')

    return {
      id: Number(inserted.lastInsertRowid),
      sessionId: input.sessionId,
      role: input.role,
      content: input.content,
      sources: input.sources ?? [],
      createdAt
    }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function listMessages(db: Db, sessionId: string, limit = 50): Message[] {
  const rows = db
    .prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT ?')
    .all(sessionId, limit)
  return rows.reverse().map(mapMessage)
}

export function listAllMessages(db: Db): Message[] {
  const rows = db.prepare('SELECT * FROM messages ORDER BY id ASC').all()
  return rows.map(mapMessage)
}

export function listRecentSummaries(db: Db, topicSlug: string, limit = 3): string[] {
  const rows = db
    .prepare(
      `SELECT summary FROM sessions
       WHERE topic_slug = ? AND summary IS NOT NULL AND summary <> ''
       ORDER BY started_at DESC LIMIT ?`
    )
    .all(topicSlug, limit) as Array<{ summary: string }>
  return rows.map((row) => row.summary)
}

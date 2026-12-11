import type { MasteryEvent, MasteryState } from '../../shared/learning'
import { nextSchedule } from './scheduler'
import { getNode } from './nodes'
import type { Db } from './sqlite'

interface MasteryRow {
  id: number
  node_id: string
  state: MasteryState
  source: string
  note: string | null
  session_id: string | null
  created_at: string
}

function mapMastery(row: unknown): MasteryEvent {
  const item = row as MasteryRow
  return {
    id: Number(item.id),
    nodeId: item.node_id,
    state: item.state,
    source: item.source,
    note: item.note,
    sessionId: item.session_id,
    createdAt: item.created_at
  }
}

const LEVEL_RANK: Record<string, number> = {
  none: 0,
  aware: 1,
  working: 2,
  deep: 3
}

function refreshAreaLevel(db: Db, nodeId: string): string | null {
  const topic = db
    .prepare('SELECT area_id FROM topics WHERE slug = (SELECT topic_slug FROM nodes WHERE id = ?)')
    .get(nodeId) as { area_id: string | null } | undefined
  const areaId = topic?.area_id ?? null
  if (!areaId) return null

  const rows = db
    .prepare(
      `SELECT n.mastery_state AS state
       FROM nodes n
       JOIN topics t ON t.slug = n.topic_slug
       WHERE t.area_id = ? AND n.archived_at IS NULL`
    )
    .all(areaId) as Array<{ state: MasteryState }>

  const hasProven = rows.some((row) => row.state === 'proven')
  const hasWork = rows.some((row) => row.state === 'practiced' || row.state === 'seen')
  const nextLevel = hasProven ? 'working' : hasWork ? 'aware' : 'none'

  const area = db
    .prepare('SELECT current_level FROM goal_areas WHERE id = ?')
    .get(areaId) as { current_level: string } | undefined
  if (!area) return null

  if ((LEVEL_RANK[nextLevel] ?? 0) > (LEVEL_RANK[area.current_level] ?? 0)) {
    db.prepare('UPDATE goal_areas SET current_level = ?, updated_at = ? WHERE id = ?').run(
      nextLevel,
      new Date().toISOString(),
      areaId
    )
    return nextLevel
  }

  return area.current_level
}

export interface SetMasteryInput {
  nodeId: string
  state: MasteryState
  source: string
  note?: string | null
  sessionId?: string | null
  createdAt?: string
  schedule?: boolean
}

export interface SetMasteryResult {
  state: MasteryState
  areaLevel: string | null
}

export function setMasteryState(db: Db, input: SetMasteryInput): SetMasteryResult {
  const node = getNode(db, input.nodeId)
  if (!node) throw new Error(`Unknown node: ${input.nodeId}`)

  const createdAt = input.createdAt ?? new Date().toISOString()
  const schedule = input.schedule ?? true

  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(
      `INSERT INTO mastery_events (node_id, state, source, note, session_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      input.nodeId,
      input.state,
      input.source,
      input.note ?? null,
      input.sessionId ?? null,
      createdAt
    )

    if (schedule) {
      if (input.state === 'practiced' || input.state === 'proven') {
        const next = nextSchedule(
          { intervalDays: node.intervalDays, ease: node.ease },
          input.state === 'proven' ? 'pass' : 'partial',
          new Date(createdAt)
        )
        db.prepare(
          `UPDATE nodes
           SET mastery_state = ?, mastery_updated_at = ?, last_tested_at = ?,
               next_review_at = ?, interval_days = ?, ease = ?, last_result = ?
           WHERE id = ?`
        ).run(
          input.state,
          createdAt,
          createdAt,
          next.nextReviewAt,
          next.intervalDays,
          next.ease,
          input.state === 'proven' ? 'pass' : 'partial',
          input.nodeId
        )
      } else {
        db.prepare(
          `UPDATE nodes
           SET mastery_state = ?, mastery_updated_at = ?,
               next_review_at = NULL, interval_days = 0, ease = 2.5, last_result = NULL
           WHERE id = ?`
        ).run(input.state, createdAt, input.nodeId)
      }
    } else {
      db.prepare(
        'UPDATE nodes SET mastery_state = ?, mastery_updated_at = ? WHERE id = ?'
      ).run(input.state, createdAt, input.nodeId)
    }

    const areaLevel = refreshAreaLevel(db, input.nodeId)
    db.exec('COMMIT')

    return { state: input.state, areaLevel }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function listMasteryEvents(db: Db, nodeId: string, limit = 50): MasteryEvent[] {
  const rows = db
    .prepare(
      `SELECT * FROM mastery_events WHERE node_id = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`
    )
    .all(nodeId, limit)
  return rows.map(mapMastery)
}

export function listAllMasteryEvents(db: Db): MasteryEvent[] {
  const rows = db
    .prepare('SELECT * FROM mastery_events ORDER BY created_at ASC, id ASC')
    .all()
  return rows.map(mapMastery)
}

export function masteryCounts(db: Db): Record<MasteryState, number> {
  const rows = db
    .prepare(
      `SELECT mastery_state AS state, COUNT(*) AS count
       FROM nodes WHERE archived_at IS NULL GROUP BY mastery_state`
    )
    .all() as Array<{ state: MasteryState; count: number }>

  const counts: Record<MasteryState, number> = {
    unknown: 0,
    seen: 0,
    practiced: 0,
    proven: 0
  }

  for (const row of rows) counts[row.state] = Number(row.count)
  return counts
}

export function masteryCountsForGoal(db: Db, goalId: string): Record<MasteryState, number> {
  const rows = db
    .prepare(
      `SELECT n.mastery_state AS state, COUNT(*) AS count
       FROM nodes n
       JOIN topics t ON t.slug = n.topic_slug
       WHERE t.goal_id = ? AND n.archived_at IS NULL
       GROUP BY n.mastery_state`
    )
    .all(goalId) as Array<{ state: MasteryState; count: number }>

  const counts: Record<MasteryState, number> = {
    unknown: 0,
    seen: 0,
    practiced: 0,
    proven: 0
  }

  for (const row of rows) counts[row.state] = Number(row.count)
  return counts
}

export function resultToMastery(result: 'pass' | 'partial' | 'fail'): MasteryState {
  if (result === 'pass') return 'proven'
  if (result === 'partial') return 'practiced'
  return 'seen'
}

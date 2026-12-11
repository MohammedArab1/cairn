import type { Db } from './sqlite'
import type { MasteryState } from '../../shared/learning'
import { parseJson } from './json'
import { confidenceFrom, statusFrom } from './confidence'
import { INITIAL_SCHEDULE, nextSchedule } from './scheduler'
import type {
  Edge,
  EdgeKind,
  Evidence,
  EvidenceKind,
  EvidenceResult,
  KnowledgeNode,
  NewEvidence,
  NewNode,
  NodeWithState
} from './types'

interface NodeRow {
  id: string
  label: string
  topic_slug: string
  domain: string | null
  aliases: string
  created_by: 'ai' | 'user'
  created_at: string
  archived_at: string | null
  last_tested_at: string | null
  next_review_at: string | null
  interval_days: number
  ease: number
  last_result: EvidenceResult | null
  mastery_state: MasteryState
  mastery_updated_at: string | null
}

interface EvidenceRow {
  id: number
  node_id: string
  kind: EvidenceKind
  result: EvidenceResult
  note: string | null
  session_id: string | null
  created_at: string
}

interface EdgeRow {
  from_id: string
  to_id: string
  kind: EdgeKind
}

function mapNode(row: unknown): KnowledgeNode {
  const item = row as NodeRow
  return {
    id: item.id,
    label: item.label,
    topicSlug: item.topic_slug,
    domain: item.domain,
    aliases: parseJson<string[]>(item.aliases, []),
    createdBy: item.created_by,
    createdAt: item.created_at,
    archivedAt: item.archived_at,
    lastTestedAt: item.last_tested_at,
    nextReviewAt: item.next_review_at,
    intervalDays: Number(item.interval_days),
    ease: Number(item.ease),
    lastResult: item.last_result,
    masteryState: item.mastery_state ?? 'unknown',
    masteryUpdatedAt: item.mastery_updated_at ?? null
  }
}

function mapEvidence(row: unknown): Evidence {
  const item = row as EvidenceRow
  return {
    id: Number(item.id),
    nodeId: item.node_id,
    kind: item.kind,
    result: item.result,
    note: item.note,
    sessionId: item.session_id,
    createdAt: item.created_at
  }
}

function mapEdge(row: unknown): Edge {
  const item = row as EdgeRow
  return { fromId: item.from_id, toId: item.to_id, kind: item.kind }
}

export interface ListNodesOptions {
  topicSlug?: string
  includeArchived?: boolean
}

export function addNodes(db: Db, inputs: NewNode[]): KnowledgeNode[] {
  if (inputs.length === 0) return []

  const insertNode = db.prepare(
    `INSERT INTO nodes (
       id, label, topic_slug, domain, aliases, created_by, created_at,
       archived_at, last_tested_at, next_review_at, interval_days, ease, last_result
     ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 0, 2.5, NULL)
     ON CONFLICT(id) DO NOTHING`
  )
  const nodeExists = db.prepare('SELECT 1 AS one FROM nodes WHERE id = ?')
  const insertEdge = db.prepare(
    'INSERT OR IGNORE INTO edges (from_id, to_id, kind) VALUES (?, ?, ?)'
  )

  db.exec('BEGIN IMMEDIATE')
  try {
    for (const input of inputs) {
      insertNode.run(
        input.id,
        input.label,
        input.topicSlug,
        input.domain ?? null,
        JSON.stringify([]),
        input.createdBy ?? 'ai',
        input.createdAt ?? new Date().toISOString()
      )
    }

    for (const input of inputs) {
      for (const target of input.prereqs ?? []) {
        if (!nodeExists.get(target)) {
          throw new Error(`Missing prerequisite node: ${target}`)
        }
        insertEdge.run(input.id, target, 'prereq')
      }
      for (const target of input.related ?? []) {
        if (!nodeExists.get(target)) {
          throw new Error(`Missing related node: ${target}`)
        }
        insertEdge.run(input.id, target, 'related')
      }
    }

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  return inputs
    .map((input) => getNode(db, input.id))
    .filter((node): node is KnowledgeNode => node !== null)
}

export function getNode(db: Db, id: string): KnowledgeNode | null {
  const row = db.prepare('SELECT * FROM nodes WHERE id = ?').get(id)
  return row ? mapNode(row) : null
}

export function listNodes(db: Db, options: ListNodesOptions = {}): KnowledgeNode[] {
  const clauses: string[] = []
  const params: string[] = []

  if (!options.includeArchived) clauses.push('archived_at IS NULL')
  if (options.topicSlug) {
    clauses.push('topic_slug = ?')
    params.push(options.topicSlug)
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = db.prepare(`SELECT * FROM nodes ${where} ORDER BY topic_slug, id`).all(...params)
  return rows.map(mapNode)
}

export function listNodesByIds(db: Db, ids: string[]): KnowledgeNode[] {
  if (ids.length === 0) return []

  const byId = new Map<string, KnowledgeNode>()
  for (let index = 0; index < ids.length; index += 500) {
    const chunk = ids.slice(index, index + 500)
    const placeholders = chunk.map(() => '?').join(', ')
    const rows = db.prepare(`SELECT * FROM nodes WHERE id IN (${placeholders})`).all(...chunk)
    for (const row of rows) {
      const node = mapNode(row)
      byId.set(node.id, node)
    }
  }

  return ids.map((id) => byId.get(id)).filter((node): node is KnowledgeNode => node !== undefined)
}

export function archiveNode(db: Db, id: string, archivedAt = new Date().toISOString()): void {
  db.prepare('UPDATE nodes SET archived_at = ? WHERE id = ?').run(archivedAt, id)
}

export function addEdge(db: Db, fromId: string, toId: string, kind: EdgeKind): void {
  const row = db
    .prepare('SELECT COUNT(*) AS count FROM nodes WHERE id IN (?, ?)')
    .get(fromId, toId) as { count: number }

  if (Number(row.count) !== 2) {
    throw new Error(`Both nodes must exist before adding an edge: ${fromId} -> ${toId}`)
  }

  db.prepare('INSERT OR IGNORE INTO edges (from_id, to_id, kind) VALUES (?, ?, ?)').run(
    fromId,
    toId,
    kind
  )
}

export function removeEdge(db: Db, fromId: string, toId: string, kind: EdgeKind): void {
  db.prepare('DELETE FROM edges WHERE from_id = ? AND to_id = ? AND kind = ?').run(
    fromId,
    toId,
    kind
  )
}

export function listEdges(db: Db, kind?: EdgeKind): Edge[] {
  const rows = kind
    ? db.prepare('SELECT * FROM edges WHERE kind = ? ORDER BY from_id, to_id').all(kind)
    : db.prepare('SELECT * FROM edges ORDER BY from_id, to_id').all()
  return rows.map(mapEdge)
}

export function getPrereqs(db: Db, nodeId: string): string[] {
  const rows = db
    .prepare("SELECT to_id FROM edges WHERE from_id = ? AND kind = 'prereq' ORDER BY to_id")
    .all(nodeId) as Array<{ to_id: string }>
  return rows.map((row) => row.to_id)
}

export function getDependents(db: Db, nodeId: string): string[] {
  const rows = db
    .prepare("SELECT from_id FROM edges WHERE to_id = ? AND kind = 'prereq' ORDER BY from_id")
    .all(nodeId) as Array<{ from_id: string }>
  return rows.map((row) => row.from_id)
}

export function getRelated(db: Db, nodeId: string): string[] {
  const rows = db
    .prepare("SELECT to_id FROM edges WHERE from_id = ? AND kind = 'related' ORDER BY to_id")
    .all(nodeId) as Array<{ to_id: string }>
  return rows.map((row) => row.to_id)
}

export function updateNodeLabel(db: Db, id: string, label: string): void {
  db.prepare('UPDATE nodes SET label = ? WHERE id = ?').run(label, id)
}

export function prerequisiteClosure(db: Db, nodeId: string): KnowledgeNode[] {
  const rows = db
    .prepare(
      `WITH RECURSIVE prereqs(id) AS (
         SELECT to_id FROM edges WHERE from_id = ? AND kind = 'prereq'
         UNION
         SELECT e.to_id
         FROM edges e
         JOIN prereqs p ON e.from_id = p.id
         WHERE e.kind = 'prereq'
       )
       SELECT n.* FROM nodes n JOIN prereqs p ON n.id = p.id`
    )
    .all(nodeId)

  return rows.map(mapNode)
}

export function addEvidence(db: Db, input: NewEvidence): Evidence {
  const parsed = input.createdAt ? new Date(input.createdAt) : new Date()
  const createdAt = Number.isFinite(parsed.getTime())
    ? parsed.toISOString()
    : new Date().toISOString()

  db.exec('BEGIN IMMEDIATE')
  try {
    const node = getNode(db, input.nodeId)
    if (!node) throw new Error(`Unknown node: ${input.nodeId}`)

    const inserted = db
      .prepare(
        `INSERT INTO evidence (node_id, kind, result, note, session_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.nodeId,
        input.kind,
        input.result,
        input.note ?? null,
        input.sessionId ?? null,
        createdAt
      )

    if (input.kind !== 'self-report') {
      const schedule = nextSchedule(
        { intervalDays: node.intervalDays, ease: node.ease },
        input.result,
        new Date(createdAt)
      )
      db.prepare(
        `UPDATE nodes
         SET last_tested_at = ?, next_review_at = ?, interval_days = ?, ease = ?, last_result = ?
         WHERE id = ?`
      ).run(
        createdAt,
        schedule.nextReviewAt,
        schedule.intervalDays,
        schedule.ease,
        input.result,
        input.nodeId
      )
    }

    const masteryState =
      input.result === 'pass' ? 'proven' : input.result === 'partial' ? 'practiced' : 'seen'
    db.prepare('UPDATE nodes SET mastery_state = ?, mastery_updated_at = ? WHERE id = ?').run(
      masteryState,
      createdAt,
      input.nodeId
    )

    db.exec('COMMIT')

    return {
      id: Number(inserted.lastInsertRowid),
      nodeId: input.nodeId,
      kind: input.kind,
      result: input.result,
      note: input.note ?? null,
      sessionId: input.sessionId ?? null,
      createdAt
    }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function listEvidence(
  db: Db,
  nodeId: string,
  order: 'asc' | 'desc' = 'asc'
): Evidence[] {
  const direction = order === 'asc' ? 'ASC' : 'DESC'
  const rows = db
    .prepare(`SELECT * FROM evidence WHERE node_id = ? ORDER BY created_at ${direction}, id ${direction}`)
    .all(nodeId)
  return rows.map(mapEvidence)
}

export function listAllEvidence(db: Db): Evidence[] {
  const rows = db.prepare('SELECT * FROM evidence ORDER BY created_at ASC, id ASC').all()
  return rows.map(mapEvidence)
}

export function evidenceForNodes(db: Db, nodeIds: string[]): Evidence[] {
  const result: Evidence[] = []

  for (let index = 0; index < nodeIds.length; index += 500) {
    const chunk = nodeIds.slice(index, index + 500)
    const placeholders = chunk.map(() => '?').join(', ')
    const rows = db
      .prepare(
        `SELECT * FROM evidence WHERE node_id IN (${placeholders}) ORDER BY created_at ASC, id ASC`
      )
      .all(...chunk)
    result.push(...rows.map(mapEvidence))
  }

  return result
}

export function nodeStates(
  db: Db,
  nodes?: KnowledgeNode[],
  now = new Date()
): Map<string, NodeWithState> {
  const list = nodes ?? listNodes(db)
  const evidence = evidenceForNodes(
    db,
    list.map((node) => node.id)
  )

  const byNode = new Map<string, Evidence[]>()
  for (const item of evidence) {
    const bucket = byNode.get(item.nodeId) ?? []
    bucket.push(item)
    byNode.set(item.nodeId, bucket)
  }

  const states = new Map<string, NodeWithState>()
  for (const node of list) {
    const confidence = confidenceFrom(byNode.get(node.id) ?? [], now.getTime())
    states.set(node.id, {
      ...node,
      confidence,
      status: statusFrom(confidence, node, now.getTime())
    })
  }

  return states
}

export function frontier(
  db: Db,
  options: { limit?: number; now?: Date } = {}
): NodeWithState[] {
  const states = nodeStates(db, undefined, options.now)
  const prereqMap = new Map<string, string[]>()

  for (const edge of listEdges(db, 'prereq')) {
    const bucket = prereqMap.get(edge.fromId) ?? []
    bucket.push(edge.toId)
    prereqMap.set(edge.fromId, bucket)
  }

  const reachable = [...states.values()].filter((node) => {
    if (node.archivedAt || node.status === 'known') return false

    const prereqs = prereqMap.get(node.id) ?? []
    return prereqs.every((id) => {
      const prereq = states.get(id)
      return prereq !== undefined && (prereq.status === 'known' || prereq.status === 'learning')
    })
  })

  reachable.sort((a, b) => b.confidence - a.confidence)
  return reachable.slice(0, options.limit ?? 50)
}

export function rebuildNodeSchedules(db: Db): number {
  const nodes = listNodes(db, { includeArchived: true })
  const evidence = listAllEvidence(db)
  const byNode = new Map<string, Evidence[]>()

  for (const item of evidence) {
    if (item.kind === 'self-report') continue
    const bucket = byNode.get(item.nodeId) ?? []
    bucket.push(item)
    byNode.set(item.nodeId, bucket)
  }

  const update = db.prepare(
    `UPDATE nodes
     SET last_tested_at = ?, next_review_at = ?, interval_days = ?, ease = ?, last_result = ?
     WHERE id = ?`
  )

  db.exec('BEGIN IMMEDIATE')
  try {
    for (const node of nodes) {
      let schedule = INITIAL_SCHEDULE
      let lastTested: string | null = null
      let lastResult: EvidenceResult | null = null

      for (const item of byNode.get(node.id) ?? []) {
        schedule = nextSchedule(schedule, item.result, new Date(item.createdAt))
        lastTested = item.createdAt
        lastResult = item.result
      }

      update.run(
        lastTested,
        schedule.nextReviewAt,
        schedule.intervalDays,
        schedule.ease,
        lastResult,
        node.id
      )
    }

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  return nodes.length
}

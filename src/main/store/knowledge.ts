import { slugify } from '../../shared/slug'
import type {
  AddKnowledgeNodeInput,
  KnowledgeDetail,
  KnowledgeEdgeView,
  KnowledgeEvidence,
  KnowledgeFilters,
  KnowledgeNodeView,
  KnowledgeSnapshot,
  MasteryState,
  TopicRef
} from '../../shared/learning'
import {
  addEdge,
  addEvidence,
  addNodes,
  archiveNode,
  getNode,
  getPrereqs,
  getRelated,
  listEdges,
  listEvidence,
  listNodes,
  nodeStates,
  prerequisiteClosure,
  removeEdge,
  updateNodeLabel
} from './nodes'
import { listMasteryEvents, resultToMastery, setMasteryState } from './mastery'
import type { Db } from './sqlite'
import { findStepByCapability, listTopics } from './topics'
import type { EvidenceResult, KnowledgeNode } from './types'

function isDue(node: KnowledgeNode, now: Date): boolean {
  if (!node.nextReviewAt) return false
  const due = Date.parse(node.nextReviewAt)
  return Number.isFinite(due) && due <= now.getTime()
}

export function countKnowledgeNodes(db: Db): number {
  const row = db
    .prepare('SELECT COUNT(*) AS count FROM nodes WHERE archived_at IS NULL')
    .get() as { count: number }
  return Number(row.count)
}

export function knowledgeSnapshot(
  db: Db,
  filters: KnowledgeFilters = {},
  now = new Date()
): KnowledgeSnapshot {
  const allNodes = listNodes(db)
  const states = nodeStates(db, allNodes, now)
  const edges = listEdges(db)

  const evidenceRows = db
    .prepare('SELECT node_id, COUNT(*) AS count FROM evidence GROUP BY node_id')
    .all() as Array<{ node_id: string; count: number }>
  const evidenceCounts = new Map(
    evidenceRows.map((row) => [row.node_id, Number(row.count)])
  )

  const prereqCounts = new Map<string, number>()
  const dependentCounts = new Map<string, number>()
  for (const edge of edges) {
    if (edge.kind !== 'prereq') continue
    prereqCounts.set(edge.fromId, (prereqCounts.get(edge.fromId) ?? 0) + 1)
    dependentCounts.set(edge.toId, (dependentCounts.get(edge.toId) ?? 0) + 1)
  }

  const topics = new Map<string, string>()
  for (const topic of listTopics(db)) topics.set(topic.slug, topic.title)
  for (const node of allNodes) {
    if (!topics.has(node.topicSlug)) topics.set(node.topicSlug, node.topicSlug)
  }

  const search = (filters.search ?? '').trim().toLowerCase()

  const nodes: KnowledgeNodeView[] = allNodes
    .map((node) => {
      const state = states.get(node.id)
      const due = isDue(node, now)
      return {
        id: node.id,
        label: node.label,
        topicSlug: node.topicSlug,
        topicTitle: topics.get(node.topicSlug) ?? node.topicSlug,
        status: state?.status ?? 'unknown',
        masteryState: node.masteryState,
        confidence: state?.confidence ?? 0,
        lastResult: node.lastResult,
        lastTestedAt: node.lastTestedAt,
        nextReviewAt: node.nextReviewAt,
        intervalDays: node.intervalDays,
        ease: node.ease,
        evidenceCount: evidenceCounts.get(node.id) ?? 0,
        prereqCount: prereqCounts.get(node.id) ?? 0,
        dependentCount: dependentCounts.get(node.id) ?? 0,
        due
      }
    })
    .filter((node) => {
      if (filters.topicSlug && node.topicSlug !== filters.topicSlug) return false

      if (filters.status && filters.status !== 'all') {
        if (filters.status === 'due') {
          if (!node.due) return false
        } else if (node.status !== filters.status) {
          return false
        }
      }

      if (filters.dueOnly && !node.due) return false
      if (
        filters.mastery &&
        filters.mastery !== 'all' &&
        node.masteryState !== filters.mastery
      ) {
        return false
      }
      if (search && !`${node.label} ${node.id}`.toLowerCase().includes(search)) return false
      return true
    })
    .sort((a, b) => a.label.localeCompare(b.label))

  const visible = new Set(nodes.map((node) => node.id))
  const visibleEdges = edges
    .filter((edge) => visible.has(edge.fromId) && visible.has(edge.toId))
    .map((edge) => ({ from: edge.fromId, to: edge.toId, kind: edge.kind }))

  const topicRefs: TopicRef[] = [...topics.entries()]
    .map(([slug, title]) => ({ slug, title }))
    .sort((a, b) => a.title.localeCompare(b.title))

  return { nodes, edges: visibleEdges, topics: topicRefs }
}

function edgeViews(db: Db, ids: string[], kind: 'prereq' | 'related'): KnowledgeEdgeView[] {
  return ids.map((id) => {
    const node = getNode(db, id)
    return { id, label: node?.label ?? id, kind }
  })
}

export function knowledgeDetail(
  db: Db,
  nodeId: string,
  now = new Date()
): KnowledgeDetail | null {
  const node = getNode(db, nodeId)
  if (!node) return null

  const snapshot = knowledgeSnapshot(db, {}, now)
  const view = snapshot.nodes.find((item) => item.id === nodeId)
  if (!view) return null

  const step = findStepByCapability(db, nodeId)
  const evidence: KnowledgeEvidence[] = listEvidence(db, nodeId, 'desc').map((item) => ({
    id: item.id,
    kind: item.kind,
    result: item.result,
    note: item.note,
    createdAt: item.createdAt
  }))

  return {
    node: view,
    evidence,
    masteryEvents: listMasteryEvents(db, nodeId),
    prereqs: edgeViews(db, getPrereqs(db, nodeId), 'prereq'),
    related: edgeViews(db, getRelated(db, nodeId), 'related'),
    question:
      step?.test.prompt ?? `Explain “${node.label}” in your own words, without notes.`,
    rubric:
      step?.test.rubric ?? [
        'States the core idea accurately',
        'Gives one concrete example',
        'Does not invent details'
      ]
  }
}

export function updateKnowledgeLabel(db: Db, nodeId: string, label: string): KnowledgeDetail {
  if (!getNode(db, nodeId)) throw new Error('Capability not found.')

  const trimmed = label.trim()
  if (trimmed.length < 3) throw new Error('The label must be at least three characters.')

  updateNodeLabel(db, nodeId, trimmed)
  return knowledgeDetail(db, nodeId) as KnowledgeDetail
}

export function markKnowledgeNode(
  db: Db,
  nodeId: string,
  result: EvidenceResult
): KnowledgeDetail {
  addEvidence(db, {
    nodeId,
    kind: 'self-report',
    result,
    note: 'Manual mark from the Knowledge page'
  })

  setMasteryState(db, {
    nodeId,
    state: resultToMastery(result),
    source: 'self-report',
    note: 'Manual mark from the Knowledge page',
    schedule: false
  })

  return knowledgeDetail(db, nodeId) as KnowledgeDetail
}

export function setKnowledgeMastery(
  db: Db,
  nodeId: string,
  state: MasteryState
): KnowledgeDetail {
  if (!getNode(db, nodeId)) throw new Error('Capability not found.')

  setMasteryState(db, {
    nodeId,
    state,
    source: 'self-report',
    note: 'Manual state change from the Knowledge page'
  })

  return knowledgeDetail(db, nodeId) as KnowledgeDetail
}

export function addKnowledgeNode(db: Db, input: AddKnowledgeNodeInput): KnowledgeDetail {
  const label = input.label.trim()
  if (label.length < 3) throw new Error('The label must be at least three characters.')

  const topicSlug = slugify(input.topicSlug) || 'general'
  const base = `${topicSlug}.${slugify(label) || 'capability'}`
  let id = base
  let suffix = 2
  while (getNode(db, id)) {
    id = `${base}-${suffix}`
    suffix += 1
  }

  addNodes(db, [
    {
      id,
      label,
      topicSlug,
      createdBy: 'user',
      prereqs: input.prereqId ? [input.prereqId] : [],
      related: input.relatedId ? [input.relatedId] : []
    }
  ])

  return knowledgeDetail(db, id) as KnowledgeDetail
}

export function addKnowledgeEdge(
  db: Db,
  fromId: string,
  toId: string,
  kind: 'prereq' | 'related'
): KnowledgeDetail {
  if (fromId === toId) throw new Error('A node cannot point at itself.')

  if (kind === 'prereq') {
    const upstream = prerequisiteClosure(db, toId)
    if (upstream.some((node) => node.id === fromId)) {
      throw new Error('That prerequisite would create a cycle.')
    }
  }

  addEdge(db, fromId, toId, kind)
  return knowledgeDetail(db, fromId) as KnowledgeDetail
}

export function removeKnowledgeEdge(
  db: Db,
  fromId: string,
  toId: string,
  kind: 'prereq' | 'related'
): KnowledgeDetail {
  removeEdge(db, fromId, toId, kind)
  return knowledgeDetail(db, fromId) as KnowledgeDetail
}

export function archiveKnowledgeNode(db: Db, nodeId: string): void {
  if (!getNode(db, nodeId)) throw new Error('Capability not found.')
  archiveNode(db, nodeId)
}

export function deleteKnowledgeNode(db: Db, nodeId: string): void {
  if (!getNode(db, nodeId)) throw new Error('Capability not found.')

  const steps = db
    .prepare('SELECT COUNT(*) AS count FROM steps WHERE capability_id = ?')
    .get(nodeId) as { count: number }

  if (Number(steps.count) > 0) {
    throw new Error('This capability is used by a plan step. Archive it instead.')
  }

  db.prepare('DELETE FROM nodes WHERE id = ?').run(nodeId)
}

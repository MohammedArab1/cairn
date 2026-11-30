import type { ReviewItem, ReviewQueue } from '../../shared/learning'
import { addEvidence, getNode, listNodesByIds, nodeStates } from './nodes'
import type { Db } from './sqlite'
import { findStepByCapability, getTopic } from './topics'
import type { EvidenceResult, KnowledgeNode } from './types'

const DAY_MS = 24 * 60 * 60 * 1000

export function countDueReviews(db: Db, now = new Date()): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM nodes
       WHERE archived_at IS NULL AND next_review_at IS NOT NULL AND next_review_at <= ?`
    )
    .get(now.toISOString()) as { count: number }

  return Number(row.count)
}

export function listDueReviews(db: Db, now = new Date()): ReviewQueue {
  const rows = db
    .prepare(
      `SELECT id FROM nodes
       WHERE archived_at IS NULL AND next_review_at IS NOT NULL AND next_review_at <= ?
       ORDER BY next_review_at ASC`
    )
    .all(now.toISOString()) as Array<{ id: string }>

  const nodes = listNodesByIds(
    db,
    rows.map((row) => row.id)
  )
  const states = nodeStates(db, nodes, now)

  const items: ReviewItem[] = nodes.map((node) => {
    const state = states.get(node.id)
    const topic = getTopic(db, node.topicSlug)
    const step = findStepByCapability(db, node.id)
    const dueAt = node.nextReviewAt ?? now.toISOString()
    const overdueDays = Math.max(
      0,
      Math.floor((now.getTime() - Date.parse(dueAt)) / DAY_MS)
    )

    return {
      nodeId: node.id,
      label: node.label,
      topicSlug: node.topicSlug,
      topicTitle: topic?.title ?? node.topicSlug,
      dueAt,
      overdueDays,
      intervalDays: node.intervalDays,
      ease: node.ease,
      confidence: state?.confidence ?? 0,
      status: state?.status ?? 'unknown',
      question:
        step?.test.prompt ?? `Explain “${node.label}” in your own words, without notes.`,
      rubric:
        step?.test.rubric ?? [
          'States the core idea accurately',
          'Gives one concrete example',
          'Does not invent details'
        ],
      lastTestedAt: node.lastTestedAt
    }
  })

  return { items, count: items.length }
}

export function recordReview(
  db: Db,
  input: { nodeId: string; result: EvidenceResult; note?: string; createdAt?: string }
): KnowledgeNode {
  const node = getNode(db, input.nodeId)
  if (!node) throw new Error('Capability not found.')

  addEvidence(db, {
    nodeId: input.nodeId,
    kind: 'review',
    result: input.result,
    note: input.note ?? null,
    createdAt: input.createdAt
  })

  return getNode(db, input.nodeId) as KnowledgeNode
}

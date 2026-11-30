import type { Evidence, EvidenceKind, KnowledgeNode, NodeStatus } from './types'

export const EVIDENCE_WEIGHTS: Record<EvidenceKind, number> = {
  'self-report': 0.2,
  placement: 0.6,
  lesson: 0.8,
  review: 1.0
}

const DAY_MS = 24 * 60 * 60 * 1000
const RECENCY_DAYS = 45

export function evidenceValue(evidence: Evidence, nowMs = Date.now()): number {
  const weight = EVIDENCE_WEIGHTS[evidence.kind]
  const passFactor =
    evidence.result === 'pass' ? 1 : evidence.result === 'partial' ? 0.4 : 0
  const createdAt = Date.parse(evidence.createdAt)
  const ageDays = Number.isFinite(createdAt) ? Math.max(0, (nowMs - createdAt) / DAY_MS) : 0
  const recency = Math.exp(-ageDays / RECENCY_DAYS)

  return weight * passFactor * recency
}

export function confidenceFrom(evidence: Evidence[], nowMs = Date.now()): number {
  const total = evidence.reduce((sum, item) => sum + evidenceValue(item, nowMs), 0)
  return Math.min(0.98, 1 - Math.exp(-total))
}

export function statusFrom(
  confidence: number,
  node: Pick<KnowledgeNode, 'nextReviewAt' | 'intervalDays'>,
  nowMs = Date.now()
): NodeStatus {
  if (confidence < 0.25) return 'unknown'
  if (confidence < 0.7) return 'learning'

  if (node.nextReviewAt && node.intervalDays > 0) {
    const due = Date.parse(node.nextReviewAt)
    const overdueMs = node.intervalDays * DAY_MS
    if (Number.isFinite(due) && nowMs > due + overdueMs) return 'decayed'
  }

  return 'known'
}

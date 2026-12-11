import type { PlacementCandidateView } from '../../shared/learning'
import { addEvidence, getNode, listNodes } from './nodes'
import { resultToMastery, setMasteryState } from './mastery'
import type { Db } from './sqlite'
import { findStepByCapability, getTopic, listSteps, updateStepStatus } from './topics'
import type { EvidenceResult } from './types'

const FALLBACK_RUBRIC = [
  'States the core idea accurately',
  'Gives one concrete example',
  'Does not invent details'
]

export function placementTopicTitle(db: Db, topicSlug: string): string {
  return getTopic(db, topicSlug)?.title ?? topicSlug
}

export function placementCandidates(db: Db, topicSlug: string): PlacementCandidateView[] {
  const candidates: PlacementCandidateView[] = []
  const seen = new Set<string>()

  for (const step of listSteps(db, topicSlug)) {
    if (!step.capabilityId || seen.has(step.capabilityId)) continue
    const node = getNode(db, step.capabilityId)
    if (!node) continue

    seen.add(node.id)
    candidates.push({
      nodeId: node.id,
      label: node.label,
      prompt: step.test.prompt,
      rubric: step.test.rubric
    })
  }

  for (const node of listNodes(db, { topicSlug })) {
    if (seen.has(node.id)) continue

    const step = findStepByCapability(db, node.id)
    candidates.push({
      nodeId: node.id,
      label: node.label,
      prompt:
        step?.test.prompt ??
        `Explain “${node.label}” in your own words, without notes.`,
      rubric: step?.test.rubric ?? FALLBACK_RUBRIC
    })
    seen.add(node.id)
  }

  return candidates
}

export function applyPlacementEvidence(
  db: Db,
  nodeId: string,
  result: EvidenceResult,
  note: string
): void {
  addEvidence(db, {
    nodeId,
    kind: 'placement',
    result,
    note
  })

  setMasteryState(db, {
    nodeId,
    state: resultToMastery(result),
    source: 'placement',
    note,
    schedule: false
  })

  const steps = db
    .prepare('SELECT id, status FROM steps WHERE capability_id = ?')
    .all(nodeId) as Array<{ id: string; status: string }>

  for (const step of steps) {
    if (result === 'pass') {
      updateStepStatus(db, step.id, 'passed')
    } else if (result === 'partial' && step.status === 'pending') {
      updateStepStatus(db, step.id, 'learning')
    }
  }
}

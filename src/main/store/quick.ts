import type { QuickAdded } from '../../shared/learning'
import { slugify } from '../../shared/slug'
import { addNodes, getNode, listNodes } from './nodes'
import { setMasteryState } from './mastery'
import type { Db } from './sqlite'

export interface QuickCapabilityInput {
  label: string
}

export function captureQuickAsk(
  db: Db,
  topic: string,
  capabilities: QuickCapabilityInput[],
  question: string
): QuickAdded[] {
  const topicSlug = slugify(topic) || 'quick-ask'
  const existing = listNodes(db, { topicSlug })
  const byLabel = new Map(
    existing.map((node) => [node.label.trim().toLowerCase(), node])
  )
  const seen = new Set<string>()
  const added: QuickAdded[] = []
  const note = `Quick ask: ${question.slice(0, 120)}`

  for (const capability of capabilities) {
    const label = capability.label.trim()
    const key = label.toLowerCase()
    if (!label || seen.has(key)) continue
    seen.add(key)

    const match = byLabel.get(key)
    if (match) {
      if (match.masteryState === 'unknown' || match.masteryState === 'seen') {
        setMasteryState(db, {
          nodeId: match.id,
          state: 'seen',
          source: 'quick-ask',
          note
        })
      }
      added.push({ id: match.id, label: match.label })
      continue
    }

    const base = `${topicSlug}.${slugify(label) || 'capability'}`
    let id = base
    let suffix = 2
    while (getNode(db, id)) {
      id = `${base}-${suffix}`
      suffix += 1
    }

    addNodes(db, [{ id, label, topicSlug, createdBy: 'ai' }])
    setMasteryState(db, {
      nodeId: id,
      state: 'seen',
      source: 'quick-ask',
      note
    })
    added.push({ id, label })
  }

  return added
}

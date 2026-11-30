import type { Suggestion } from '../../shared/learning'
import { frontier, getNode, getPrereqs } from './nodes'
import type { Db } from './sqlite'
import { getTopic } from './topics'
import type { NodeWithState } from './types'

export interface RawSuggestion {
  topic: string
  nodeIds: string[]
  reason: string
  estimatedMinutes: number
}

function formatList(items: string[]): string {
  if (items.length === 0) return ''
  if (items.length === 1) return items[0]
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
}

function reasonForNode(db: Db, node: NodeWithState): string {
  const topic = getTopic(db, node.topicSlug)
  const title = topic?.title ?? node.topicSlug
  const prereqLabels = getPrereqs(db, node.id)
    .map((id) => getNode(db, id)?.label)
    .filter((label): label is string => Boolean(label))

  if (prereqLabels.length > 0) {
    return `You already have ${formatList(prereqLabels.slice(0, 2))}. This is the next reachable step in ${title}.`
  }

  return `This is a reachable next step in ${title}.`
}

export function fallbackSuggestions(
  db: Db,
  frontierNodes?: NodeWithState[]
): Suggestion[] {
  const nodes = frontierNodes ?? frontier(db)
  const groups = new Map<string, NodeWithState[]>()

  for (const node of nodes) {
    const bucket = groups.get(node.topicSlug) ?? []
    bucket.push(node)
    groups.set(node.topicSlug, bucket)
  }

  const suggestions: Suggestion[] = []

  for (const [topicSlug, group] of groups) {
    if (suggestions.length >= 3) break

    const sorted = [...group].sort((a, b) => b.confidence - a.confidence)
    const node = sorted[0]
    if (!node) continue

    const topic = getTopic(db, topicSlug)
    suggestions.push({
      topic: topic?.title ?? topicSlug,
      topicSlug,
      nodeIds: [node.id],
      nodeLabels: [node.label],
      reason: reasonForNode(db, node),
      estimatedMinutes: 30
    })
  }

  return suggestions
}

export function sanitizeSuggestions(
  db: Db,
  raw: RawSuggestion[],
  frontierNodes: NodeWithState[]
): Suggestion[] {
  const allowed = new Map(frontierNodes.map((node) => [node.id, node]))
  const usedTopics = new Set<string>()
  const usedNodes = new Set<string>()
  const suggestions: Suggestion[] = []

  for (const item of raw) {
    if (suggestions.length >= 3) break

    const validIds = item.nodeIds.filter(
      (id) => allowed.has(id) && !usedNodes.has(id)
    )
    if (validIds.length === 0) continue

    const first = allowed.get(validIds[0])
    if (!first) continue

    const topicSlug = first.topicSlug
    if (usedTopics.has(topicSlug)) continue

    const sameTopicIds = validIds.filter(
      (id) => allowed.get(id)?.topicSlug === topicSlug
    )
    if (sameTopicIds.length === 0) continue

    const topic = getTopic(db, topicSlug)
    const reason = item.reason.trim()

    suggestions.push({
      topic: item.topic || topic?.title || topicSlug,
      topicSlug,
      nodeIds: sameTopicIds,
      nodeLabels: sameTopicIds.map((id) => allowed.get(id)?.label ?? id),
      reason: reason.length >= 5 ? reason : reasonForNode(db, first),
      estimatedMinutes: Math.min(60, Math.max(10, Math.round(item.estimatedMinutes)))
    })

    usedTopics.add(topicSlug)
    for (const id of sameTopicIds) usedNodes.add(id)
  }

  if (suggestions.length < 3) {
    for (const fallback of fallbackSuggestions(db, frontierNodes)) {
      if (suggestions.length >= 3) break
      if (usedTopics.has(fallback.topicSlug)) continue
      suggestions.push(fallback)
      usedTopics.add(fallback.topicSlug)
    }
  }

  return suggestions
}

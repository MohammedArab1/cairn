import { randomUUID } from 'crypto'
import type { RecommendResult, Suggestion } from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { listTopicSummaries } from '../store/lessons'
import { frontier, getNode, getPrereqs } from '../store/nodes'
import { getProfile } from '../store/profile'
import {
  fallbackSuggestions,
  sanitizeSuggestions,
  type RawSuggestion
} from '../store/recommend'
import type { Db } from '../store/sqlite'
import { getTopic } from '../store/topics'
import { createProvider } from './factory'
import { runJsonAction } from './runAction'
import { recommendResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

interface CacheEntry {
  key: string
  suggestions: Suggestion[]
  source: 'model' | 'frontier'
  at: number
}

const CACHE_MS = 10 * 60 * 1000
let cache: CacheEntry | null = null

function buildContext(db: Db, nodes: ReturnType<typeof frontier>): string {
  const profile = getProfile(db)
  const goals =
    profile.goals.length > 0
      ? profile.goals.map((goal) => `- ${goal.text}`).join('\n')
      : '- (none)'
  const preferences =
    Object.entries(profile.preferences).length > 0
      ? Object.entries(profile.preferences)
          .map(
            ([key, value]) =>
              `- ${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`
          )
          .join('\n')
      : '- (none)'

  const frontierLines = nodes
    .map((node) => {
      const topic = getTopic(db, node.topicSlug)
      const prereqs = getPrereqs(db, node.id)
        .map((id) => getNode(db, id)?.label)
        .filter((label): label is string => Boolean(label))
      return `- [${node.id}] ${node.label} — ${topic?.title ?? node.topicSlug} (confidence ${node.confidence.toFixed(2)}; prereqs: ${prereqs.join(', ') || 'none'})`
    })
    .join('\n')

  const recent =
    listTopicSummaries(db)
      .slice(0, 3)
      .map((topic) => `- ${topic.title}: ${topic.passedCount}/${topic.stepCount} steps passed`)
      .join('\n') || '- (none)'

  return [
    '# Learner',
    'Goals:',
    goals,
    'Preferences:',
    preferences,
    '# Frontier (reachable capabilities)',
    frontierLines,
    '# Recent topics',
    recent,
    '# Task',
    'Choose up to three suggestions. Every nodeId must come from the frontier list. Do not repeat a topic.'
  ].join('\n')
}

export async function getRecommendations(
  db: Db,
  settings: Settings,
  force = false
): Promise<RecommendResult> {
  const nodes = frontier(db).slice(0, 30)
  if (nodes.length === 0) {
    return { ok: true, suggestions: [], source: 'frontier' }
  }

  const profile = getProfile(db)
  const key = [
    nodes.map((node) => node.id).join(','),
    JSON.stringify(profile.goals),
    settings.provider,
    settings.model
  ].join('|')

  if (
    !force &&
    cache &&
    cache.key === key &&
    Date.now() - cache.at < CACHE_MS
  ) {
    return { ok: true, suggestions: cache.suggestions, source: cache.source }
  }

  const effective = resolveEffectiveSettings(settings)
  const fallback = fallbackSuggestions(db, nodes)

  try {
    const provider = await createProvider(effective, {
      requireKey: true,
      sessionId: randomUUID()
    })

    const mockSuggestions: RawSuggestion[] = nodes.slice(0, 3).map((node) => {
      const topic = getTopic(db, node.topicSlug)
      return {
        topic: topic?.title ?? node.topicSlug,
        nodeIds: [node.id],
        reason: `This is the next reachable step in ${topic?.title ?? node.topicSlug}.`,
        estimatedMinutes: 30
      }
    })

    const result = await runJsonAction({
      provider,
      settings: effective,
      action: 'recommend',
      context: buildContext(db, nodes),
      schema: recommendResultSchema,
      maxTokens: 1500,
      mock: () => ({ suggestions: mockSuggestions })
    })

    const suggestions = sanitizeSuggestions(db, result.suggestions, nodes)
    if (suggestions.length > 0) {
      cache = { key, suggestions, source: 'model', at: Date.now() }
      return { ok: true, suggestions, source: 'model' }
    }
  } catch {
    // Recommendations degrade to the deterministic frontier.
  }

  cache = { key, suggestions: fallback, source: 'frontier', at: Date.now() }
  return { ok: true, suggestions: fallback, source: 'frontier' }
}

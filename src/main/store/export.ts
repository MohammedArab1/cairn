import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { Db } from './sqlite'
import { listAllEvidence, listEdges, listNodes } from './nodes'
import { listAllMasteryEvents } from './mastery'
import { listAllMessages, listSessions } from './sessions'
import { getProfile } from './profile'
import { listMetrics } from './metrics'
import { listGoals } from './goals'
import { listSteps, listTopics } from './topics'
import type { Metric } from './types'

export interface ExportResult {
  directory: string
  files: string[]
  counts: Record<string, number>
}

const METRIC_COLUMNS = [
  'id',
  'topicSlug',
  'stepId',
  'createdAt',
  'firstAttempt',
  'seconds',
  'rating',
  'ratingNote',
  'note',
  'tokensIn',
  'tokensOut'
] as const

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function metricsCsv(metrics: Metric[]): string {
  const header = METRIC_COLUMNS.join(',')
  const rows = metrics.map((metric) =>
    METRIC_COLUMNS.map((column) =>
      csvEscape((metric as unknown as Record<string, unknown>)[column])
    ).join(',')
  )
  return [header, ...rows].join('\n') + '\n'
}

export function exportSnapshot(db: Db, targetDir: string, now = new Date()): ExportResult {
  mkdirSync(targetDir, { recursive: true })

  const files: string[] = []
  const writeJson = (name: string, value: unknown): void => {
    writeFileSync(join(targetDir, name), `${JSON.stringify(value, null, 2)}\n`)
    files.push(name)
  }
  const writeJsonLines = (name: string, rows: unknown[]): void => {
    writeFileSync(
      join(targetDir, name),
      rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length > 0 ? '\n' : '')
    )
    files.push(name)
  }

  const profile = getProfile(db)
  const topics = listTopics(db)
  const steps = topics.flatMap((topic) => listSteps(db, topic.slug))
  const nodes = listNodes(db, { includeArchived: true })
  const edges = listEdges(db)
  const evidence = listAllEvidence(db)
  const masteryEvents = listAllMasteryEvents(db)
  const goals = listGoals(db)
  const sessions = listSessions(db)
  const messages = listAllMessages(db)
  const metrics = listMetrics(db)

  writeJson('profile.json', profile)
  writeJson('goals.json', goals)
  writeJson('topics.json', topics)
  writeJson('steps.json', steps)
  writeJson('nodes.json', nodes)
  writeJson('edges.json', edges)
  writeJsonLines('evidence.jsonl', evidence)
  writeJsonLines('mastery-events.jsonl', masteryEvents)
  writeJson('sessions.json', sessions)
  writeJsonLines('messages.jsonl', messages)
  writeFileSync(join(targetDir, 'metrics.csv'), metricsCsv(metrics))
  files.push('metrics.csv')

  const counts = {
    profile: 1,
    goals: goals.length,
    topics: topics.length,
    steps: steps.length,
    nodes: nodes.length,
    edges: edges.length,
    evidence: evidence.length,
    masteryEvents: masteryEvents.length,
    sessions: sessions.length,
    messages: messages.length,
    metrics: metrics.length
  }

  writeJson('manifest.json', {
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    counts
  })

  return { directory: targetDir, files, counts }
}

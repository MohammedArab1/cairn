import type { SearchSource, TopicBrief } from '../../shared/learning'
import type { Db } from './sqlite'
import { parseJson } from './json'
import type { NewStep, NewTopic, PlanStep, Topic } from './types'

interface TopicRow {
  slug: string
  title: string
  goal: string | null
  destination: string | null
  depth: string | null
  session_minutes: number | null
  status: string
  brief: string
  goal_id: string | null
  area_id: string | null
  sources: string
  created_at: string
}

interface StepRow {
  id: string
  topic_slug: string
  position: number
  title: string
  capability_id: string | null
  status: string
  test_kind: string | null
  test_prompt: string | null
  rubric: string
  updated_at: string
}

function mapTopic(row: unknown): Topic {
  const item = row as TopicRow
  const brief = parseJson<TopicBrief | null>(item.brief, null)
  const hasBrief = brief !== null && typeof brief === 'object' && Object.keys(brief).length > 0

  return {
    slug: item.slug,
    title: item.title,
    goal: item.goal,
    destination: item.destination,
    depth: item.depth,
    sessionMinutes: item.session_minutes === null ? null : Number(item.session_minutes),
    status: item.status,
    brief: hasBrief ? brief : null,
    goalId: item.goal_id ?? null,
    areaId: item.area_id ?? null,
    sources: parseJson<SearchSource[]>(item.sources, []),
    createdAt: item.created_at
  }
}

function mapStep(row: unknown): PlanStep {
  const item = row as StepRow
  return {
    id: item.id,
    topicSlug: item.topic_slug,
    position: Number(item.position),
    title: item.title,
    capabilityId: item.capability_id,
    status: item.status,
    test: {
      kind: item.test_kind ?? 'free-response',
      prompt: item.test_prompt ?? '',
      rubric: parseJson<string[]>(item.rubric, [])
    },
    updatedAt: item.updated_at
  }
}

export function createTopic(db: Db, input: NewTopic): Topic {
  const createdAt = input.createdAt ?? new Date().toISOString()

  db.prepare(
    `INSERT INTO topics (
       slug, title, goal, destination, depth, session_minutes, status, brief,
       goal_id, area_id, sources, created_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(slug) DO UPDATE SET
       title = excluded.title,
       goal = excluded.goal,
       destination = excluded.destination,
       depth = excluded.depth,
       session_minutes = excluded.session_minutes,
       status = excluded.status,
       brief = excluded.brief,
       goal_id = excluded.goal_id,
       area_id = excluded.area_id,
       sources = excluded.sources`
  ).run(
    input.slug,
    input.title,
    input.goal ?? null,
    input.destination ?? null,
    input.depth ?? null,
    input.sessionMinutes ?? null,
    input.status ?? 'active',
    JSON.stringify(input.brief ?? null),
    input.goalId ?? null,
    input.areaId ?? null,
    JSON.stringify(input.sources ?? []),
    createdAt
  )

  return getTopic(db, input.slug) as Topic
}

export function getTopic(db: Db, slug: string): Topic | null {
  const row = db.prepare('SELECT * FROM topics WHERE slug = ?').get(slug)
  return row ? mapTopic(row) : null
}

export function listTopics(db: Db): Topic[] {
  const rows = db.prepare('SELECT * FROM topics ORDER BY created_at DESC').all()
  return rows.map(mapTopic)
}

export function updateTopicStatus(db: Db, slug: string, status: string): void {
  db.prepare('UPDATE topics SET status = ? WHERE slug = ?').run(status, slug)
}

export function createSteps(db: Db, steps: NewStep[]): PlanStep[] {
  if (steps.length === 0) return []

  const insert = db.prepare(
    `INSERT INTO steps (
       id, topic_slug, position, title, capability_id, status,
       test_kind, test_prompt, rubric, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )

  db.exec('BEGIN IMMEDIATE')
  try {
    for (const step of steps) {
      insert.run(
        step.id,
        step.topicSlug,
        step.position,
        step.title,
        step.capabilityId ?? null,
        step.status ?? 'pending',
        step.testKind ?? 'free-response',
        step.testPrompt ?? '',
        JSON.stringify(step.rubric ?? []),
        step.updatedAt ?? new Date().toISOString()
      )
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  return steps
    .map((step) => getStep(db, step.id))
    .filter((step): step is PlanStep => step !== null)
}

export function getStep(db: Db, id: string): PlanStep | null {
  const row = db.prepare('SELECT * FROM steps WHERE id = ?').get(id)
  return row ? mapStep(row) : null
}

export function findStepByCapability(db: Db, capabilityId: string): PlanStep | null {
  const row = db
    .prepare('SELECT * FROM steps WHERE capability_id = ? ORDER BY position ASC LIMIT 1')
    .get(capabilityId)
  return row ? mapStep(row) : null
}

export function listSteps(db: Db, topicSlug: string): PlanStep[] {
  const rows = db
    .prepare('SELECT * FROM steps WHERE topic_slug = ? ORDER BY position ASC')
    .all(topicSlug)
  return rows.map(mapStep)
}

export function updateStepStatus(db: Db, id: string, status: string): void {
  db.prepare('UPDATE steps SET status = ?, updated_at = ? WHERE id = ?').run(
    status,
    new Date().toISOString(),
    id
  )
}

export function updateStepTest(
  db: Db,
  id: string,
  test: { kind: string; prompt: string; rubric: string[] }
): void {
  db.prepare(
    'UPDATE steps SET test_kind = ?, test_prompt = ?, rubric = ?, updated_at = ? WHERE id = ?'
  ).run(test.kind, test.prompt, JSON.stringify(test.rubric), new Date().toISOString(), id)
}

export function deleteStep(db: Db, id: string): void {
  db.prepare('DELETE FROM steps WHERE id = ?').run(id)
}

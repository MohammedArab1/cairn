import type { GoalPlanSaveInput, SavePlanInput } from '../../shared/learning'
import { slugify } from '../../shared/slug'
import { getGoal, getGoalArea } from './goals'
import { listNodes } from './nodes'
import type { Db } from './sqlite'
import { getTopic, listSteps } from './topics'
import type { PlanStep, Topic } from './types'

export interface SavePlanResult {
  topic: Topic
  steps: PlanStep[]
  warnings: string[]
}

export function savePlan(db: Db, input: SavePlanInput): SavePlanResult {
  const { brief, steps } = input

  if (steps.length === 0) throw new Error('A plan needs at least one step.')

  const planIds = new Set<string>()
  for (const step of steps) {
    const id = step.capability.id
    if (planIds.has(id)) throw new Error(`Duplicate capability id: ${id}`)
    planIds.add(id)
  }

  const base = slugify(brief.topicTitle) || 'topic'
  let slug = base
  let suffix = 2
  while (getTopic(db, slug)) {
    slug = `${base}-${suffix}`
    suffix += 1
  }

  const existing = new Set(listNodes(db, { includeArchived: true }).map((node) => node.id))
  const warnings: string[] = []
  const edges: Array<{ fromId: string; toId: string; kind: 'prereq' | 'related' }> = []

  for (const step of steps) {
    const groups = [
      { kind: 'prereq' as const, targets: step.capability.prereqs },
      { kind: 'related' as const, targets: step.capability.related }
    ]

    for (const group of groups) {
      for (const target of group.targets) {
        if (target === step.capability.id) {
          warnings.push(`Dropped a self ${group.kind} link on ${step.capability.id}.`)
          continue
        }
        if (planIds.has(target) || existing.has(target)) {
          edges.push({ fromId: step.capability.id, toId: target, kind: group.kind })
        } else {
          warnings.push(
            `Dropped ${group.kind} link ${step.capability.id} → ${target}: the node does not exist.`
          )
        }
      }
    }
  }

  const now = new Date().toISOString()

  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(
      `INSERT INTO topics (slug, title, goal, destination, depth, session_minutes, status, brief, goal_id, area_id, sources, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NULL, NULL, '[]', ?)`
    ).run(
      slug,
      brief.topicTitle,
      brief.destination.label,
      brief.destination.label,
      brief.destination.impliedDepth,
      brief.sessionMinutes,
      JSON.stringify(brief),
      now
    )

    const insertNode = db.prepare(
      `INSERT INTO nodes (
         id, label, topic_slug, domain, aliases, created_by, created_at,
         archived_at, last_tested_at, next_review_at, interval_days, ease, last_result
       ) VALUES (?, ?, ?, NULL, '[]', 'ai', ?, NULL, NULL, NULL, 0, 2.5, NULL)
       ON CONFLICT(id) DO NOTHING`
    )
    for (const step of steps) {
      insertNode.run(step.capability.id, step.capability.label, slug, now)
    }

    const insertEdge = db.prepare(
      'INSERT OR IGNORE INTO edges (from_id, to_id, kind) VALUES (?, ?, ?)'
    )
    for (const edge of edges) {
      insertEdge.run(edge.fromId, edge.toId, edge.kind)
    }

    const insertStep = db.prepare(
      `INSERT INTO steps (
         id, topic_slug, position, title, capability_id, status,
         test_kind, test_prompt, rubric, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    )
    steps.forEach((step, index) => {
      insertStep.run(
        `${slug}-s${index + 1}`,
        slug,
        index,
        step.title,
        step.capability.id,
        step.test.kind,
        step.test.prompt,
        JSON.stringify(step.test.rubric),
        now
      )
    })

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  return {
    topic: getTopic(db, slug) as Topic,
    steps: listSteps(db, slug),
    warnings
  }
}

export function saveGoalPlan(db: Db, input: GoalPlanSaveInput): SavePlanResult {
  const goal = getGoal(db, input.goalId)
  if (!goal) throw new Error('Goal not found.')
  const area = getGoalArea(db, input.areaId)
  if (!area || area.goalId !== goal.id) throw new Error('Goal area not found.')

  if (input.steps.length === 0) throw new Error('A plan needs at least one step.')

  const planIds = new Set<string>()
  for (const step of input.steps) {
    if (planIds.has(step.capability.id)) {
      throw new Error(`Duplicate capability id: ${step.capability.id}`)
    }
    planIds.add(step.capability.id)
  }

  const base = slugify(input.title || area.title) || 'lesson-path'
  let slug = base
  let suffix = 2
  while (getTopic(db, slug)) {
    slug = `${base}-${suffix}`
    suffix += 1
  }

  const existing = new Set(listNodes(db, { includeArchived: true }).map((node) => node.id))
  const warnings: string[] = []
  const edges: Array<{ fromId: string; toId: string; kind: 'prereq' | 'related' }> = []

  for (const step of input.steps) {
    for (const group of [
      { kind: 'prereq' as const, targets: step.capability.prereqs },
      { kind: 'related' as const, targets: step.capability.related }
    ]) {
      for (const target of group.targets) {
        if (target === step.capability.id) {
          warnings.push(`Dropped a self ${group.kind} link on ${step.capability.id}.`)
          continue
        }
        if (planIds.has(target) || existing.has(target)) {
          edges.push({ fromId: step.capability.id, toId: target, kind: group.kind })
        } else {
          warnings.push(
            `Dropped ${group.kind} link ${step.capability.id} → ${target}: the node does not exist.`
          )
        }
      }
    }
  }

  const now = new Date().toISOString()
  const sessionMinutes = input.sessionMinutes ?? 30

  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(
      `INSERT INTO topics (
         slug, title, goal, destination, depth, session_minutes, status, brief,
         goal_id, area_id, sources, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'active', '{}', ?, ?, ?, ?)`
    ).run(
      slug,
      input.title.trim() || area.title,
      area.title,
      `${area.currentLevel} → ${area.targetLevel}`,
      area.targetLevel,
      sessionMinutes,
      goal.id,
      area.id,
      JSON.stringify(input.sources ?? []),
      now
    )

    const insertNode = db.prepare(
      `INSERT INTO nodes (
         id, label, topic_slug, domain, aliases, created_by, created_at,
         archived_at, last_tested_at, next_review_at, interval_days, ease, last_result
       ) VALUES (?, ?, ?, NULL, '[]', 'ai', ?, NULL, NULL, NULL, 0, 2.5, NULL)
       ON CONFLICT(id) DO NOTHING`
    )
    for (const step of input.steps) {
      insertNode.run(step.capability.id, step.capability.label, slug, now)
    }

    const insertEdge = db.prepare(
      'INSERT OR IGNORE INTO edges (from_id, to_id, kind) VALUES (?, ?, ?)'
    )
    for (const edge of edges) {
      insertEdge.run(edge.fromId, edge.toId, edge.kind)
    }

    const insertStep = db.prepare(
      `INSERT INTO steps (
         id, topic_slug, position, title, capability_id, status,
         test_kind, test_prompt, rubric, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    )
    input.steps.forEach((step, index) => {
      insertStep.run(
        `${slug}-s${index + 1}`,
        slug,
        index,
        step.title,
        step.capability.id,
        step.test.kind,
        step.test.prompt,
        JSON.stringify(step.test.rubric),
        now
      )
    })

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  return {
    topic: getTopic(db, slug) as Topic,
    steps: listSteps(db, slug),
    warnings
  }
}

import { randomUUID } from 'crypto'
import type {
  Goal,
  GoalArea,
  GoalAreaStatus,
  GoalAreaUpdateInput,
  GoalCreateInput,
  GoalFeedbackInput,
  GoalSnapshot,
  GoalSummary,
  GoalTargetLevel,
  SearchSource
} from '../../shared/learning'
import { parseJson } from './json'
import { listTopicSummaries } from './lessons'
import { masteryCountsForGoal } from './mastery'
import type { Db } from './sqlite'

interface GoalRow {
  id: string
  title: string
  description: string
  scope: 'focused' | 'broad'
  status: 'active' | 'archived' | 'completed'
  sources: string
  created_at: string
  updated_at: string
}

interface AreaRow {
  id: string
  goal_id: string
  title: string
  why: string
  target_level: GoalTargetLevel
  current_level: 'none' | 'aware' | 'working' | 'deep'
  priority: 'low' | 'medium' | 'high'
  status: GoalAreaStatus
  source: 'ai' | 'user'
  position: number
  created_at: string
  updated_at: string
}

const LEVEL_RANK: Record<string, number> = {
  none: 0,
  aware: 1,
  working: 2,
  deep: 3
}

const PRIORITY_RANK: Record<string, number> = {
  low: 1,
  medium: 2,
  high: 3
}

function mapArea(row: unknown): GoalArea {
  const item = row as AreaRow
  return {
    id: item.id,
    goalId: item.goal_id,
    title: item.title,
    why: item.why,
    targetLevel: item.target_level,
    currentLevel: item.current_level,
    priority: item.priority,
    status: item.status,
    source: item.source,
    position: Number(item.position),
    createdAt: item.created_at,
    updatedAt: item.updated_at
  }
}

function listAreas(db: Db, goalId: string): GoalArea[] {
  const rows = db
    .prepare(
      'SELECT * FROM goal_areas WHERE goal_id = ? ORDER BY position ASC, created_at ASC, id ASC'
    )
    .all(goalId)
  return rows.map(mapArea)
}

function mapGoal(db: Db, row: unknown): Goal {
  const item = row as GoalRow
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    scope: item.scope,
    status: item.status,
    areas: listAreas(db, item.id),
    sources: parseJson<SearchSource[]>(item.sources, []),
    createdAt: item.created_at,
    updatedAt: item.updated_at
  }
}

export function getGoal(db: Db, id: string): Goal | null {
  const row = db.prepare('SELECT * FROM goals WHERE id = ?').get(id)
  return row ? mapGoal(db, row) : null
}

export function listGoals(db: Db): Goal[] {
  const rows = db.prepare('SELECT * FROM goals ORDER BY created_at DESC, rowid DESC').all()
  return rows.map((row) => mapGoal(db, row))
}

export function getActiveGoal(db: Db): Goal | null {
  const row = db
    .prepare(
      "SELECT * FROM goals WHERE status = 'active' ORDER BY created_at DESC, rowid DESC LIMIT 1"
    )
    .get()
  return row ? mapGoal(db, row) : null
}

export function getGoalArea(db: Db, areaId: string): GoalArea | null {
  const row = db.prepare('SELECT * FROM goal_areas WHERE id = ?').get(areaId)
  return row ? mapArea(row) : null
}

export function createGoal(db: Db, input: GoalCreateInput): Goal {
  const id = randomUUID()
  const now = new Date().toISOString()

  if (input.areas.length === 0) throw new Error('A goal map needs at least one area.')
  const seen = new Set<string>()
  for (const area of input.areas) {
    if (!area.id.trim()) throw new Error('Every area needs an id.')
    if (seen.has(area.id)) throw new Error(`Duplicate area id: ${area.id}`)
    seen.add(area.id)
  }

  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(
      `INSERT INTO goals (id, title, description, scope, status, sources, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`
    ).run(
      id,
      input.title.trim(),
      input.description.trim(),
      input.scope,
      JSON.stringify(input.sources ?? []),
      now,
      now
    )

    const insertArea = db.prepare(
      `INSERT INTO goal_areas (
         id, goal_id, title, why, target_level, current_level, priority, status, source,
         position, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 'ai', ?, ?, ?)`
    )

    input.areas.forEach((area, index) => {
      insertArea.run(
        area.id,
        id,
        area.title.trim(),
        area.why.trim(),
        area.targetLevel,
        area.currentLevel,
        area.priority,
        index,
        now,
        now
      )
    })

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  return getGoal(db, id) as Goal
}

export function updateGoalArea(db: Db, input: GoalAreaUpdateInput): Goal {
  const area = getGoalArea(db, input.areaId)
  if (!area) throw new Error('Goal area not found.')

  const allowed = ['title', 'why', 'targetLevel', 'currentLevel', 'priority', 'status'] as const
  const fields: string[] = []
  const values: Array<string | null> = []

  for (const key of allowed) {
    const value = input.patch[key]
    if (value === undefined) continue
    const column =
      key === 'targetLevel'
        ? 'target_level'
        : key === 'currentLevel'
          ? 'current_level'
          : key
    fields.push(`${column} = ?`)
    values.push(value)
  }

  if (fields.length > 0) {
    values.push(new Date().toISOString(), area.id)
    db.prepare(`UPDATE goal_areas SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`).run(
      ...values
    )
  }

  return getGoal(db, area.goalId) as Goal
}

function raiseTarget(current: GoalTargetLevel): GoalTargetLevel {
  if (current === 'aware') return 'working'
  if (current === 'working') return 'deep'
  return 'deep'
}

export function recordGoalFeedback(db: Db, input: GoalFeedbackInput): Goal {
  const area = getGoalArea(db, input.areaId)
  if (!area) throw new Error('Goal area not found.')
  if (area.goalId !== input.goalId) throw new Error('That area does not belong to this goal.')

  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO goal_feedback (goal_id, area_id, action, note, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(input.goalId, input.areaId, input.action, input.note ?? null, now)

  if (input.action === 'enough') {
    db.prepare("UPDATE goal_areas SET status = 'enough', updated_at = ? WHERE id = ?").run(
      now,
      area.id
    )
  } else if (input.action === 'deeper') {
    db.prepare(
      "UPDATE goal_areas SET status = 'active', target_level = ?, updated_at = ? WHERE id = ?"
    ).run(raiseTarget(area.targetLevel), now, area.id)
  } else if (input.action === 'ignore' || input.action === 'wrong') {
    db.prepare("UPDATE goal_areas SET status = 'ignored', updated_at = ? WHERE id = ?").run(
      now,
      area.id
    )
  } else if (input.action === 'accept' || input.action === 'skip') {
    db.prepare("UPDATE goal_areas SET status = 'active', updated_at = ? WHERE id = ?").run(
      now,
      area.id
    )
  }

  return getGoal(db, area.goalId) as Goal
}

export function rankGoalGaps(db: Db, goalId: string): GoalArea[] {
  return getGoal(db, goalId)
    ?.areas.filter((area) => {
      if (area.status !== 'active') return false
      return LEVEL_RANK[area.targetLevel] > LEVEL_RANK[area.currentLevel]
    })
    .sort((a, b) => {
      const scoreA = (LEVEL_RANK[a.targetLevel] - LEVEL_RANK[a.currentLevel]) * PRIORITY_RANK[a.priority]
      const scoreB = (LEVEL_RANK[b.targetLevel] - LEVEL_RANK[b.currentLevel]) * PRIORITY_RANK[b.priority]
      return (
        scoreB - scoreA ||
        PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] ||
        a.position - b.position ||
        a.title.localeCompare(b.title)
      )
    }) ?? []
}

export function gapReason(area: GoalArea, others: GoalArea[]): string {
  const priority = area.priority === 'high' ? 'high-priority' : area.priority
  const covered = others.filter((item) => item.status === 'enough').length
  const ignored = others.filter((item) => item.status === 'ignored').length

  const whyNot = [
    covered > 0 ? `${covered} area${covered === 1 ? '' : 's'} marked enough` : '',
    ignored > 0 ? `${ignored} area${ignored === 1 ? '' : 's'} set aside` : ''
  ]
    .filter(Boolean)
    .join(', ')

  return `This is a ${priority} gap for your goal: you are at ${area.currentLevel} and the target is ${area.targetLevel}.${
    whyNot ? ` ${whyNot} are not in the way.` : ''
  }`
}

export function goalSnapshot(db: Db, goalId?: string): GoalSnapshot | null {
  const requested = goalId ? getGoal(db, goalId) : null
  const goal = requested && requested.status === 'active' ? requested : getActiveGoal(db)
  if (!goal) return null

  const gaps = rankGoalGaps(db, goal.id)
  const lessons = listTopicSummaries(db).filter((topic) => topic.goalId === goal.id)

  return {
    goal,
    gaps,
    nextGap: gaps[0] ?? null,
    mastery: masteryCountsForGoal(db, goal.id),
    lessons
  }
}

export function listActiveGoalSummaries(db: Db): GoalSummary[] {
  return listGoals(db)
    .filter((goal) => goal.status === 'active')
    .map((goal) => {
      const gaps = rankGoalGaps(db, goal.id)
      return {
        id: goal.id,
        title: goal.title,
        description: goal.description,
        scope: goal.scope,
        areaCount: goal.areas.length,
        gapCount: gaps.length,
        nextGapTitle: gaps[0]?.title ?? null,
        updatedAt: goal.updatedAt
      }
    })
}

export function activeGoalSnapshot(db: Db): GoalSnapshot | null {
  return goalSnapshot(db)
}

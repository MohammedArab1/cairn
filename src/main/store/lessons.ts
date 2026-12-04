import { randomUUID } from 'crypto'
import type {
  ApplyWritebackInput,
  ApplyWritebackResult,
  LessonMessage,
  LessonSessionView,
  LessonStep,
  LessonWorkspace,
  TopicSummary
} from '../../shared/learning'
import { addEvidence, addNodes, listNodes } from './nodes'
import { recordMetric } from './metrics'
import { getProfile, updateProfile } from './profile'
import { createSession, endSession, getSession, listMessages } from './sessions'
import type { Db } from './sqlite'
import { getTopic, listSteps, updateStepStatus } from './topics'
import type { EvidenceResult, Message, PlanStep } from './types'

function toLessonStep(step: PlanStep): LessonStep {
  return {
    id: step.id,
    position: step.position,
    title: step.title,
    capabilityId: step.capabilityId,
    status: step.status,
    test: step.test
  }
}

function toLessonMessage(message: Message): LessonMessage {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt
  }
}

interface SummaryRow {
  slug: string
  title: string
  status: string
  created_at: string
  step_count: number
  passed_count: number | null
  active_step_id: string | null
}

export function listTopicSummaries(db: Db): TopicSummary[] {
  const rows = db
    .prepare(
      `SELECT
         t.slug,
         t.title,
         t.status,
         t.created_at,
         COUNT(s.id) AS step_count,
         SUM(CASE WHEN s.status = 'passed' THEN 1 ELSE 0 END) AS passed_count,
         (
           SELECT id FROM steps
           WHERE topic_slug = t.slug AND status IN ('pending', 'learning')
           ORDER BY position ASC LIMIT 1
         ) AS active_step_id
       FROM topics t
       LEFT JOIN steps s ON s.topic_slug = t.slug
       WHERE t.status != 'background'
       GROUP BY t.slug
       ORDER BY t.created_at DESC`
    )
    .all() as unknown as SummaryRow[]

  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    status: row.status,
    stepCount: Number(row.step_count),
    passedCount: Number(row.passed_count ?? 0),
    activeStepId: row.active_step_id,
    createdAt: row.created_at
  }))
}

export function getLessonWorkspace(db: Db, slug: string): LessonWorkspace | null {
  const topic = getTopic(db, slug)
  if (!topic) return null

  const steps = listSteps(db, slug).map(toLessonStep)
  const active = steps.find((step) => step.status === 'pending' || step.status === 'learning')

  return {
    topic: { slug: topic.slug, title: topic.title },
    steps,
    activeStepId: active?.id ?? null,
    progress: {
      passed: steps.filter((step) => step.status === 'passed').length,
      total: steps.length
    }
  }
}

export function openLessonSession(db: Db, slug: string, stepId: string): LessonSessionView {
  const topic = getTopic(db, slug)
  if (!topic) throw new Error('Topic not found.')

  const step = listSteps(db, slug).find((item) => item.id === stepId)
  if (!step) throw new Error('Step not found.')

  const existing = db
    .prepare(
      `SELECT id FROM sessions
       WHERE topic_slug = ? AND step_id = ? AND ended_at IS NULL
       ORDER BY started_at DESC LIMIT 1`
    )
    .get(slug, stepId) as { id: string } | undefined

  let sessionId = existing?.id

  if (!sessionId) {
    sessionId = randomUUID()
    createSession(db, {
      id: sessionId,
      topicSlug: slug,
      stepId,
      opencodeSession: randomUUID()
    })
  }

  const session = getSession(db, sessionId)
  if (!session) throw new Error('Could not open the lesson session.')

  return {
    sessionId: session.id,
    topic: { slug: topic.slug, title: topic.title },
    step: toLessonStep(step),
    messages: listMessages(db, session.id, 100).map(toLessonMessage)
  }
}

export interface RecordGradeInput {
  topicSlug: string
  stepId: string
  stepTitle: string
  capabilityId: string
  result: EvidenceResult
  evidenceNote: string
  feedback: string
  sessionId: string
}

export function recordLessonGrade(
  db: Db,
  input: RecordGradeInput
): { firstAttempt: boolean; stepStatus: string; metricId: number } {
  const prior = db
    .prepare("SELECT COUNT(*) AS count FROM evidence WHERE node_id = ? AND kind = 'lesson'")
    .get(input.capabilityId) as { count: number }

  const firstAttempt = Number(prior.count) === 0
  const stepStatus = input.result === 'pass' ? 'passed' : 'learning'

  addEvidence(db, {
    nodeId: input.capabilityId,
    kind: 'lesson',
    result: input.result,
    note: input.evidenceNote,
    sessionId: input.sessionId
  })

  updateStepStatus(db, input.stepId, stepStatus)

  const metric = recordMetric(db, {
    topicSlug: input.topicSlug,
    stepId: input.stepId,
    firstAttempt: firstAttempt ? input.result : null,
    note: input.feedback.slice(0, 500)
  })

  if (input.result === 'pass') {
    endSession(db, input.sessionId, {
      summary: `Passed “${input.stepTitle}”. ${input.feedback}`.slice(0, 500)
    })
  }

  return { firstAttempt, stepStatus, metricId: metric.id }
}

export function applyWriteback(db: Db, input: ApplyWritebackInput): ApplyWritebackResult {
  try {
    const topic = getTopic(db, input.topicSlug)
    if (!topic) throw new Error('Topic not found.')

    const { proposal } = input
    const existing = new Set(listNodes(db, { includeArchived: true }).map((node) => node.id))
    const suggestedIds = new Set(proposal.suggestedNodes.map((node) => node.id))

    const newNodes = proposal.suggestedNodes
      .filter((node) => !existing.has(node.id))
      .map((node) => ({
        id: node.id,
        label: node.label,
        topicSlug: topic.slug,
        createdBy: 'ai' as const,
        prereqs: node.prereqs.filter(
          (id) => id !== node.id && (existing.has(id) || suggestedIds.has(id))
        ),
        related: node.related.filter(
          (id) => id !== node.id && (existing.has(id) || suggestedIds.has(id))
        )
      }))

    if (newNodes.length > 0) addNodes(db, newNodes)

    let applied = newNodes.length
    const warnings: string[] = []
    const steps = listSteps(db, topic.slug)

    for (const adjustment of proposal.planAdjustments) {
      const step = steps.find((item) => item.id === adjustment.stepId)
      if (!step) {
        warnings.push(`Unknown step in plan adjustment: ${adjustment.stepId}`)
        continue
      }
      if (adjustment.action === 'skip') {
        updateStepStatus(db, step.id, 'skipped')
        applied += 1
      } else {
        warnings.push(`“${adjustment.action}” is not applied automatically yet.`)
      }
    }

    const preferenceUpdates = proposal.profileUpdates.filter((update) =>
      update.field.startsWith('preferences.')
    )
    if (preferenceUpdates.length > 0) {
      const preferences = { ...getProfile(db).preferences }
      for (const update of preferenceUpdates) {
        preferences[update.field.slice('preferences.'.length)] = update.value
      }
      updateProfile(db, { preferences })
      applied += preferenceUpdates.length
    }

    const ignored = proposal.profileUpdates.length - preferenceUpdates.length
    if (ignored > 0) {
      warnings.push(`${ignored} profile suggestion(s) need manual review.`)
    }

    return { ok: true, applied, warnings }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

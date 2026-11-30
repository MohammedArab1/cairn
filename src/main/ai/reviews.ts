import { randomUUID } from 'crypto'
import type { ReviewGradePayload } from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { getNode } from '../store/nodes'
import { recordReview } from '../store/reviews'
import type { Db } from '../store/sqlite'
import { findStepByCapability, getTopic } from '../store/topics'
import { createProvider } from './factory'
import { runJsonAction } from './runAction'
import { gradeResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

export async function gradeReview(
  db: Db,
  settings: Settings,
  nodeId: string,
  answer: string
): Promise<ReviewGradePayload> {
  const node = getNode(db, nodeId)
  if (!node) throw new Error('Capability not found.')

  const topic = getTopic(db, node.topicSlug)
  const step = findStepByCapability(db, nodeId)
  const question =
    step?.test.prompt ?? `Explain “${node.label}” in your own words, without notes.`
  const rubric =
    step?.test.rubric ?? [
      'States the core idea accurately',
      'Gives one concrete example',
      'Does not invent details'
    ]

  const answerText = answer.trim()
  if (!answerText) throw new Error('Write an answer before submitting.')

  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const context = [
    '# Review',
    `Topic: ${topic?.title ?? node.topicSlug}`,
    `Capability: ${node.label}`,
    `Question: ${question}`,
    'Rubric:',
    ...rubric.map((point) => `- ${point}`),
    '# Learner answer',
    answerText
  ].join('\n')

  const grade = await runJsonAction({
    provider,
    settings: effective,
    action: 'grade',
    context,
    schema: gradeResultSchema,
    maxTokens: 1500,
    mock: () => ({
      result: answerText.length >= 30 ? ('pass' as const) : ('partial' as const),
      feedback:
        answerText.length >= 30
          ? 'You recalled the core idea and gave enough detail to show it is still there.'
          : 'The recall is thin. The core idea is missing or has no example.',
      missedPoints:
        answerText.length >= 30
          ? []
          : ['State the core idea', 'Add one concrete example from memory'],
      evidenceNote: `Review answer (${answerText.length} chars): ${answerText.slice(0, 120)}`
    })
  })

  const updated = recordReview(db, {
    nodeId,
    result: grade.result,
    note: grade.evidenceNote
  })

  return {
    result: grade.result,
    feedback: grade.feedback,
    missedPoints: grade.missedPoints,
    evidenceNote: grade.evidenceNote,
    nextReviewAt: updated.nextReviewAt ?? new Date().toISOString(),
    intervalDays: updated.intervalDays,
    ease: updated.ease
  }
}

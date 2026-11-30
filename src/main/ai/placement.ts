import { randomUUID } from 'crypto'
import type {
  PlacementAnswerResult,
  PlacementCandidateView,
  PlacementGrade,
  PlacementStartResult,
  PlacementStopResult,
  PlacementView
} from '../../shared/learning'
import { applyLadderResult, createLadder, type LadderState } from '../../shared/placement'
import type { Settings } from '../../shared/types'
import { applyPlacementEvidence, placementCandidates, placementTopicTitle } from '../store/placement'
import type { Db } from '../store/sqlite'
import { toAiError } from './errors'
import { createProvider } from './factory'
import { runJsonAction } from './runAction'
import { gradeResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

interface PlacementSession {
  id: string
  topicSlug: string
  topicTitle: string
  candidates: PlacementCandidateView[]
  state: LadderState
}

const sessions = new Map<string, PlacementSession>()

function toView(session: PlacementSession): PlacementView {
  const { state } = session
  const current =
    state.current !== null ? session.candidates[state.current] ?? null : null

  const results = state.results.map((entry) => {
    const candidate = session.candidates[entry.index]
    return {
      nodeId: candidate?.nodeId ?? '',
      label: candidate?.label ?? '',
      result: entry.result
    }
  })

  return {
    sessionId: session.id,
    topicSlug: session.topicSlug,
    topicTitle: session.topicTitle,
    question: current,
    asked: state.asked.length,
    maxQuestions: state.maxQuestions,
    done: state.done,
    results,
    summary: state.done
      ? {
          known: results.filter((entry) => entry.result === 'pass').map((entry) => entry.label),
          unknown: results
            .filter((entry) => entry.result !== 'pass')
            .map((entry) => entry.label),
          assessed: results.length
        }
      : null
  }
}

export function startPlacement(db: Db, topicSlug: string): PlacementStartResult {
  try {
    const candidates = placementCandidates(db, topicSlug)
    if (candidates.length === 0) {
      return {
        ok: false,
        error: 'This topic has no capabilities yet. Create a plan first.'
      }
    }

    const session: PlacementSession = {
      id: randomUUID(),
      topicSlug,
      topicTitle: placementTopicTitle(db, topicSlug),
      candidates,
      state: createLadder(candidates.length)
    }
    sessions.set(session.id, session)

    return { ok: true, view: toView(session) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export async function answerPlacement(
  db: Db,
  settings: Settings,
  sessionId: string,
  answer: string
): Promise<PlacementAnswerResult> {
  try {
    const session = sessions.get(sessionId)
    if (!session) throw new Error('Placement session not found.')
    if (session.state.done || session.state.current === null) {
      throw new Error('This placement is already finished.')
    }

    const candidate = session.candidates[session.state.current]
    if (!candidate) throw new Error('Placement question not found.')

    const answerText = answer.trim()
    if (!answerText) throw new Error('Write an answer before submitting.')

    const effective = resolveEffectiveSettings(settings)
    const provider = await createProvider(effective, {
      requireKey: true,
      sessionId: randomUUID()
    })

    const context = [
      '# Placement question',
      `Topic: ${session.topicTitle}`,
      `Capability: ${candidate.label}`,
      `Question: ${candidate.prompt}`,
      'Rubric:',
      ...candidate.rubric.map((point) => `- ${point}`),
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
        result:
          answerText.length >= 30
            ? ('pass' as const)
            : answerText.length >= 15
              ? ('partial' as const)
              : ('fail' as const),
        feedback:
          answerText.length >= 30
            ? 'That is enough to place you above this capability.'
            : answerText.length >= 15
              ? 'Partly there. The placement will treat this as shaky.'
              : 'That is not enough to place you above this capability.',
        missedPoints:
          answerText.length >= 30
            ? []
            : ['State the core idea', 'Add one concrete example'],
        evidenceNote: `Placement answer (${answerText.length} chars): ${answerText.slice(0, 120)}`
      })
    })

    applyPlacementEvidence(db, candidate.nodeId, grade.result, grade.evidenceNote)
    session.state = applyLadderResult(session.state, grade.result)

    const payload: PlacementGrade = {
      result: grade.result,
      feedback: grade.feedback,
      missedPoints: grade.missedPoints,
      evidenceNote: grade.evidenceNote
    }

    return { ok: true, grade: payload, view: toView(session) }
  } catch (error) {
    return { ok: false, error: toAiError(error) }
  }
}

export function stopPlacement(sessionId: string): PlacementStopResult {
  const session = sessions.get(sessionId)
  if (!session) return { ok: false, error: 'Placement session not found.' }

  session.state = { ...session.state, current: null, done: true }
  return { ok: true, view: toView(session) }
}

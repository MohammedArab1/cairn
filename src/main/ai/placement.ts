import { randomUUID } from 'crypto'
import type {
  PlacementAnswerResult,
  PlacementCandidateView,
  PlacementGrade,
  PlacementStartResult,
  PlacementStopResult,
  PlacementView,
  SearchSource
} from '../../shared/learning'
import {
  applyLadderResultAt,
  createLadder,
  fallbackIndex,
  finishLadder,
  type LadderState
} from '../../shared/placement'
import type { Settings } from '../../shared/types'
import { searchForAction, sourcesBlockFor } from '../search'
import { applyPlacementEvidence, placementCandidates, placementTopicTitle } from '../store/placement'
import type { Db } from '../store/sqlite'
import { toAiError } from './errors'
import { createProvider } from './factory'
import type { Provider } from './provider'
import { runJsonAction } from './runAction'
import { diagnoseResultSchema, gradeResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

interface SessionQuestion {
  index: number
  nodeId: string
  label: string
  prompt: string
  rubric: string[]
}

interface PlacementSession {
  id: string
  topicSlug: string
  topicTitle: string
  candidates: PlacementCandidateView[]
  state: LadderState
  question: SessionQuestion | null
  sources: SearchSource[]
}

const sessions = new Map<string, PlacementSession>()

function toView(session: PlacementSession): PlacementView {
  const { state } = session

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
    question: session.question
      ? {
          nodeId: session.question.nodeId,
          label: session.question.label,
          prompt: session.question.prompt,
          rubric: session.question.rubric
        }
      : null,
    sources: session.sources,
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

function fallbackQuestion(session: PlacementSession): {
  done: boolean
  question: SessionQuestion | null
} {
  const index = fallbackIndex(session.state)
  if (index === null) return { done: true, question: null }

  const candidate = session.candidates[index]
  if (!candidate) return { done: true, question: null }

  return {
    done: false,
    question: {
      index,
      nodeId: candidate.nodeId,
      label: candidate.label,
      prompt: candidate.prompt,
      rubric: candidate.rubric
    }
  }
}

async function chooseQuestion(
  settings: Settings,
  session: PlacementSession,
  provider: Provider
): Promise<{ done: boolean; question: SessionQuestion | null }> {
  const fallback = fallbackQuestion(session)
  const fallbackValue = fallback.question
  if (!fallbackValue) return fallback

  try {
    const resultById = new Map(
      session.state.results.map((entry) => [
        session.candidates[entry.index]?.nodeId ?? '',
        entry.result
      ])
    )

    const candidateLines = session.candidates.map((candidate, index) => {
      const asked = session.state.asked.includes(index)
      const result = resultById.get(candidate.nodeId)
      return `- [${index}] ${candidate.nodeId} — ${candidate.label}${
        asked ? ` (asked: ${result ?? 'unknown'})` : ''
      }`
    })

    const context = [
      '# Placement state',
      `Topic: ${session.topicTitle}`,
      `Questions asked: ${session.state.asked.length} of ${session.state.maxQuestions}`,
      `Remaining range: ${session.state.low} to ${session.state.high}`,
      'Candidates, ordered easiest to hardest:',
      ...candidateLines,
      '# Questions already asked',
      ...session.state.results.map((entry) => {
        const candidate = session.candidates[entry.index]
        return `- ${candidate?.label ?? 'unknown'}: ${entry.result}`
      }),
      '# Task',
      'Choose one unasked candidate inside the remaining range. Write one short production question and a rubric. If the spread is stable, return done.',
      sourcesBlockFor(session.sources)
    ]
      .filter(Boolean)
      .join('\n\n')

    const diagnosis = await runJsonAction({
      provider,
      settings,
      action: 'diagnose',
      context,
      schema: diagnoseResultSchema,
      maxTokens: 1200,
      mock: () => ({
        done: false,
        targetNodeId: fallbackValue.nodeId,
        question: fallbackValue.prompt,
        rubric: fallbackValue.rubric
      })
    })

    if (diagnosis.done) {
      if (session.state.asked.length >= 2) return { done: true, question: null }
      return fallback
    }

    const index = session.candidates.findIndex(
      (candidate) => candidate.nodeId === diagnosis.targetNodeId
    )
    const inRange = index >= session.state.low && index <= session.state.high

    if (index < 0 || session.state.asked.includes(index) || !inRange) {
      return fallback
    }

    const candidate = session.candidates[index]
    if (!candidate) return fallback

    return {
      done: false,
      question: {
        index,
        nodeId: candidate.nodeId,
        label: candidate.label,
        prompt: diagnosis.question,
        rubric: diagnosis.rubric
      }
    }
  } catch {
    return fallback
  }
}

export async function startPlacement(
  db: Db,
  settings: Settings,
  topicSlug: string
): Promise<PlacementStartResult> {
  try {
    const candidates = placementCandidates(db, topicSlug)
    if (candidates.length === 0) {
      return {
        ok: false,
        error: 'This topic has no capabilities yet. Create a plan first.'
      }
    }

    const effective = resolveEffectiveSettings(settings)
    const topicTitle = placementTopicTitle(db, topicSlug)
    const bundle = await searchForAction(db, settings, 'diagnose', {
      topic: topicTitle,
      area: topicTitle
    })
    const provider = await createProvider(effective, {
      requireKey: true,
      sessionId: randomUUID()
    })

    const session: PlacementSession = {
      id: randomUUID(),
      topicSlug,
      topicTitle,
      candidates,
      state: createLadder(candidates.length),
      question: null,
      sources: bundle.sources
    }
    sessions.set(session.id, session)

    const choice = await chooseQuestion(effective, session, provider)
    if (choice.done || !choice.question) {
      session.state = finishLadder(session.state)
      session.question = null
    } else {
      session.question = choice.question
    }

    return { ok: true, view: toView(session) }
  } catch (error) {
    return { ok: false, error: toAiError(error).message }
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
    if (session.state.done) throw new Error('This placement is already finished.')

    const question = session.question
    if (!question) throw new Error('Placement question not found.')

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
      `Capability: ${question.label}`,
      `Question: ${question.prompt}`,
      'Rubric:',
      ...question.rubric.map((point) => `- ${point}`),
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

    applyPlacementEvidence(db, question.nodeId, grade.result, grade.evidenceNote)
    session.state = applyLadderResultAt(session.state, question.index, grade.result)
    session.question = null

    if (!session.state.done) {
      const choice = await chooseQuestion(effective, session, provider)
      if (choice.done || !choice.question) {
        session.state = finishLadder(session.state)
        session.question = null
      } else {
        session.question = choice.question
      }
    }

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

  session.state = finishLadder(session.state)
  session.question = null
  return { ok: true, view: toView(session) }
}

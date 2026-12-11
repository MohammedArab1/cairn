import type {
  GradePayload,
  LessonMessage,
  SearchSource,
  WritebackProposal
} from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { readPromptFile } from '../prompts'
import { searchForAction, sourcesBlockFor } from '../search'
import { buildLearnerContext } from '../store/context'
import { getGoal, getGoalArea } from '../store/goals'
import { recordLessonGrade } from '../store/lessons'
import type { Db } from '../store/sqlite'
import { getSession, listMessages, appendMessage } from '../store/sessions'
import { getTopic, listSteps, updateStepStatus } from '../store/topics'
import type { Message, PlanStep, Session, Topic } from '../store/types'
import { createProvider } from './factory'
import type { ChatMessage } from './provider'
import { runJsonAction } from './runAction'
import { gradeResultSchema, writebackResultSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

interface LessonContext {
  session: Session
  step: PlanStep
  topic: Topic
}

export interface LessonSendOutcome {
  userMessage: LessonMessage
  assistantMessage: LessonMessage
}

export interface LessonGradeOutcome {
  grade: GradePayload
  writeback: WritebackProposal | null
  writebackSources: SearchSource[]
}

function toLessonMessage(message: Message): LessonMessage {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    sources: message.sources,
    createdAt: message.createdAt
  }
}

function loadContext(db: Db, sessionId: string): LessonContext {
  const session = getSession(db, sessionId)
  if (!session) throw new Error('Lesson session not found.')

  const topic = getTopic(db, session.topicSlug)
  if (!topic) throw new Error('Topic not found.')

  const step = listSteps(db, topic.slug).find((item) => item.id === session.stepId)
  if (!step) throw new Error('Step not found.')

  return { session, step, topic }
}

function buildTeachMessages(
  db: Db,
  context: LessonContext,
  transcript: Message[],
  sources: SearchSource[],
  instruction?: string
): ChatMessage[] {
  const learner = buildLearnerContext(db, { topicSlug: context.topic.slug }).text
  const stepBlock = [
    '# Current step',
    `Title: ${context.step.title}`,
    `Capability: ${context.step.capabilityId ?? 'unspecified'}`,
    `Test (do not reveal verbatim): ${context.step.test.prompt}`,
    'Rubric:',
    ...context.step.test.rubric.map((point) => `- ${point}`)
  ].join('\n')
  const sourceBlock = sourcesBlockFor(sources)

  const messages: ChatMessage[] = [
    { role: 'system', content: readPromptFile('system') },
    {
      role: 'user',
      content: [readPromptFile('teach'), learner, stepBlock, sourceBlock]
        .filter(Boolean)
        .join('\n\n')
    }
  ]

  for (const message of transcript) {
    if (message.role === 'system') continue
    messages.push({ role: message.role, content: message.content })
  }

  if (instruction) {
    messages.push({ role: 'user', content: instruction })
  }

  return messages
}

async function streamReply(
  db: Db,
  settings: Settings,
  context: LessonContext,
  messages: ChatMessage[],
  sources: SearchSource[],
  onDelta: (delta: string) => void
): Promise<Message> {
  const provider = await createProvider(settings, {
    requireKey: true,
    sessionId: context.session.opencodeSession
  })

  let text = ''

  if (settings.streaming) {
    const response = await provider.streamChat(
      {
        model: settings.model,
        messages,
        maxTokens: 3000,
        temperature: 0.4
      },
      {
        onDelta: (delta) => {
          text += delta
          onDelta(delta)
        }
      }
    )
    text = response.text
  } else {
    const response = await provider.chat({
      model: settings.model,
      messages,
      maxTokens: 3000,
      temperature: 0.4
    })
    text = response.text
    onDelta(text)
  }

  const content = text.trim()
  if (!content) throw new Error('The provider returned an empty reply.')

  const assistant = appendMessage(db, {
    sessionId: context.session.id,
    role: 'assistant',
    content,
    sources
  })

  if (context.step.status === 'pending') {
    updateStepStatus(db, context.step.id, 'learning')
  }

  return assistant
}

export async function beginLesson(
  db: Db,
  settings: Settings,
  sessionId: string,
  onDelta: (delta: string) => void
): Promise<LessonMessage> {
  const effective = resolveEffectiveSettings(settings)
  const context = loadContext(db, sessionId)
  const area = context.topic.areaId ? getGoalArea(db, context.topic.areaId) : null
  const goal = area ? getGoal(db, area.goalId) : null
  const bundle = await searchForAction(db, settings, 'teach', {
    goal: goal ? [goal.title, goal.description].filter(Boolean).join(' ') : undefined,
    topic: context.topic.title,
    area: area?.title,
    step: context.step.title,
    discussion: [context.step.test.prompt, ...context.step.test.rubric].join(' ')
  })
  const messages = buildTeachMessages(
    db,
    context,
    [],
    bundle.sources,
    'Teach this step now. Begin with the first idea, then one concrete example. Do not ask a question first.'
  )

  const message = await streamReply(
    db,
    effective,
    context,
    messages,
    bundle.sources,
    onDelta
  )
  return toLessonMessage(message)
}

function isQuestion(text: string): boolean {
  return (
    text.includes('?') ||
    /^(what|why|how|when|where|who|which|can|could|should|would|is|are|do|does|did|explain|tell me)\b/i.test(
      text.trim()
    )
  )
}

export async function sendLessonMessage(
  db: Db,
  settings: Settings,
  sessionId: string,
  content: string,
  onDelta: (delta: string) => void
): Promise<LessonSendOutcome> {
  const effective = resolveEffectiveSettings(settings)
  const context = loadContext(db, sessionId)
  const trimmed = content.trim()
  if (!trimmed) throw new Error('The message is empty.')

  const area = context.topic.areaId ? getGoalArea(db, context.topic.areaId) : null
  const goal = area ? getGoal(db, area.goalId) : null
  const previous = listMessages(db, sessionId, 20)
  const lastSources =
    [...previous].reverse().find((message) => message.role === 'assistant')?.sources ?? []

  const sources =
    isQuestion(trimmed) || lastSources.length === 0
      ? (
          await searchForAction(db, settings, 'teach', {
            goal: goal ? [goal.title, goal.description].filter(Boolean).join(' ') : undefined,
            topic: context.topic.title,
            area: area?.title,
            step: context.step.title,
            question: trimmed,
            discussion: [context.step.test.prompt, ...context.step.test.rubric].join(' ')
          })
        ).sources
      : lastSources

  const userMessage = appendMessage(db, {
    sessionId,
    role: 'user',
    content: trimmed
  })

  const transcript = listMessages(db, sessionId, 20)
  const messages = buildTeachMessages(db, context, transcript, sources)
  const assistant = await streamReply(
    db,
    effective,
    context,
    messages,
    sources,
    onDelta
  )

  return {
    userMessage: toLessonMessage(userMessage),
    assistantMessage: toLessonMessage(assistant)
  }
}

async function proposeWriteback(
  db: Db,
  settings: Settings,
  context: LessonContext,
  feedback: string,
  sessionId: string
): Promise<{ proposal: WritebackProposal; sources: SearchSource[] }> {
  const bundle = await searchForAction(db, settings, 'writeback', {
    topic: context.topic.title,
    step: context.step.title
  })
  const transcript = listMessages(db, sessionId, 8)
  const promptContext = [
    '# Session',
    `Topic: ${context.topic.title}`,
    `Step: ${context.step.title}`,
    `Feedback: ${feedback}`,
    '# Recent messages',
    ...transcript.map((message) => `${message.role}: ${message.content.slice(0, 500)}`),
    sourcesBlockFor(bundle.sources)
  ]
    .filter(Boolean)
    .join('\n\n')

  const provider = await createProvider(settings, {
    requireKey: true,
    sessionId: context.session.opencodeSession
  })

  const proposal = await runJsonAction({
    provider,
    settings,
    action: 'writeback',
    context: promptContext,
    schema: writebackResultSchema,
    maxTokens: 2000,
    mock: () => ({
      profileUpdates: [],
      suggestedNodes: [],
      planAdjustments: []
    })
  })

  return {
    proposal: {
      profileUpdates: proposal.profileUpdates.map((update) => ({
        field: update.field,
        value: update.value,
        ...(update.reason ? { reason: update.reason } : {})
      })),
      suggestedNodes: proposal.suggestedNodes.map((node) => ({
        id: node.id,
        label: node.label,
        prereqs: node.prereqs,
        related: node.related
      })),
      planAdjustments: proposal.planAdjustments.map((adjustment) => ({
        stepId: adjustment.stepId,
        action: adjustment.action,
        reason: adjustment.reason
      }))
    },
    sources: bundle.sources
  }
}

export async function gradeLesson(
  db: Db,
  settings: Settings,
  sessionId: string,
  answer: string
): Promise<LessonGradeOutcome> {
  const effective = resolveEffectiveSettings(settings)
  const context = loadContext(db, sessionId)

  if (!context.step.capabilityId) {
    throw new Error('This step has no capability to record.')
  }

  const answerText = answer.trim()
  if (!answerText) throw new Error('Write an answer before submitting.')

  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: context.session.opencodeSession
  })

  const promptContext = [
    '# Test',
    `Question: ${context.step.test.prompt}`,
    'Rubric:',
    ...context.step.test.rubric.map((point) => `- ${point}`),
    '# Learner answer',
    answerText
  ].join('\n')

  const grade = await runJsonAction({
    provider,
    settings: effective,
    action: 'grade',
    context: promptContext,
    schema: gradeResultSchema,
    maxTokens: 1500,
    mock: () => ({
      result: answerText.length >= 30 ? ('pass' as const) : ('partial' as const),
      feedback:
        answerText.length >= 30
          ? 'You covered the core points and kept the claim separate from the evidence. The structure is sound.'
          : 'The answer is too thin. It needs a clear main claim and at least one concrete example.',
      missedPoints:
        answerText.length >= 30
          ? []
          : ['State the main claim in one sentence', 'Add one concrete example or piece of evidence'],
      evidenceNote: `Lesson test answer (${answerText.length} chars): ${answerText.slice(0, 120)}`
    })
  })

  const recorded = recordLessonGrade(db, {
    topicSlug: context.topic.slug,
    stepId: context.step.id,
    stepTitle: context.step.title,
    capabilityId: context.step.capabilityId,
    result: grade.result,
    evidenceNote: grade.evidenceNote,
    feedback: grade.feedback,
    sessionId
  })

  let writeback: WritebackProposal | null = null
  let writebackSources: SearchSource[] = []
  if (grade.result === 'pass') {
    try {
      const result = await proposeWriteback(
        db,
        effective,
        context,
        grade.feedback,
        sessionId
      )
      writeback = result.proposal
      writebackSources = result.sources
    } catch {
      writeback = null
      writebackSources = []
    }
  }

  return {
    grade: {
      result: grade.result,
      feedback: grade.feedback,
      missedPoints: grade.missedPoints,
      evidenceNote: grade.evidenceNote,
      firstAttempt: recorded.firstAttempt,
      stepStatus: recorded.stepStatus,
      masteryState: recorded.masteryState,
      metricId: recorded.metricId
    },
    writeback,
    writebackSources
  }
}

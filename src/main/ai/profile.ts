import { randomUUID } from 'crypto'
import type {
  ProfileChatInput,
  ProfileProposal,
  ProfileVerificationGradeInput,
  ProfileVerificationQuestion
} from '../../shared/learning'
import type { Settings } from '../../shared/types'
import { readPromptFile } from '../prompts'
import { buildLearnerContext } from '../store/context'
import { getNode, listNodes } from '../store/nodes'
import { applyPlacementEvidence } from '../store/placement'
import {
  selectVerificationClaims,
  type AppliedProfileClaim
} from '../store/profileInterview'
import type { Db } from '../store/sqlite'
import { createProvider } from './factory'
import { mockProfileProposal } from './fixtures'
import type { ChatMessage } from './provider'
import { runJsonAction } from './runAction'
import { gradeResultSchema, profileProposalSchema, profileVerificationQuestionsSchema } from './schemas'
import { resolveEffectiveSettings } from './settings'

const VERIFICATION_RUBRIC = [
  'States the core idea accurately',
  'Gives one concrete example',
  'Does not invent details'
]

function profileLearnerContext(db: Db): string {
  const nodeIds = listNodes(db)
    .slice(0, 80)
    .map((node) => node.id)
  return buildLearnerContext(db, { nodeIds }).text
}

function fallbackQuestion(label: string): string {
  return `Explain “${label}” in your own words, without notes.`
}

export async function chatProfile(
  db: Db,
  settings: Settings,
  input: ProfileChatInput,
  onDelta: (delta: string) => void
): Promise<string> {
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const learner = profileLearnerContext(db)
  const system = [readPromptFile('profile'), learner].filter(Boolean).join('\n\n')
  const messages: ChatMessage[] = [{ role: 'system', content: system }]

  for (const message of input.messages.slice(-16)) {
    messages.push({
      role: message.role,
      content: message.content.slice(0, 6000)
    })
  }

  messages.push({ role: 'user', content: input.question })

  const response = await provider.streamChat(
    {
      model: effective.model,
      messages,
      maxTokens: 1200,
      temperature: 0.5
    },
    { onDelta }
  )

  const message = response.text.trim()
  if (!message) throw new Error('The provider returned an empty reply.')
  return message
}

export async function captureProfile(
  db: Db,
  settings: Settings,
  messages: ProfileChatInput['messages']
): Promise<ProfileProposal> {
  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const transcript = messages
    .map((message) => `${message.role}: ${message.content}`)
    .join('\n\n')
  const learner = profileLearnerContext(db)
  const context = [learner, '# Interview transcript', transcript].filter(Boolean).join('\n\n')

  return runJsonAction({
    provider,
    settings: effective,
    action: 'profile-capture',
    context,
    schema: profileProposalSchema,
    maxTokens: 5000,
    mock: () => mockProfileProposal()
  })
}

export async function prepareProfileVerification(
  settings: Settings,
  claims: AppliedProfileClaim[]
): Promise<ProfileVerificationQuestion[]> {
  const selected = selectVerificationClaims(claims, 5)
  if (selected.length === 0) return []

  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const context = [
    '# Claims to verify',
    ...selected.map(
      (claim) => `- ${claim.nodeId} — ${claim.label} (claimed: ${claim.claim}, area: ${claim.areaTitle})`
    )
  ].join('\n')

  const result = await runJsonAction({
    provider,
    settings: effective,
    action: 'profile-verify',
    context,
    schema: profileVerificationQuestionsSchema,
    maxTokens: 2500,
    mock: () => ({
      questions: selected.map((claim) => ({
        nodeId: claim.nodeId,
        prompt: fallbackQuestion(claim.label),
        rubric: [...VERIFICATION_RUBRIC]
      }))
    })
  })

  const byNode = new Map(result.questions.map((question) => [question.nodeId, question]))

  return selected.map((claim) => {
    const question = byNode.get(claim.nodeId)
    return {
      nodeId: claim.nodeId,
      label: claim.label,
      prompt: question?.prompt ?? fallbackQuestion(claim.label),
      rubric:
        question && question.rubric.length > 0 ? question.rubric : [...VERIFICATION_RUBRIC]
    }
  })
}

export async function gradeProfileVerification(
  db: Db,
  settings: Settings,
  input: ProfileVerificationGradeInput
) {
  const node = getNode(db, input.nodeId)
  if (!node) throw new Error('The claimed capability no longer exists.')

  const effective = resolveEffectiveSettings(settings)
  const provider = await createProvider(effective, {
    requireKey: true,
    sessionId: randomUUID()
  })

  const context = [
    '# Background verification',
    `Capability: ${node.label}`,
    `Question: ${input.prompt}`,
    'Rubric:',
    ...input.rubric.map((point) => `- ${point}`),
    '# Learner answer',
    input.answer
  ].join('\n')

  const answerLength = input.answer.trim().length
  const grade = await runJsonAction({
    provider,
    settings: effective,
    action: 'grade',
    context,
    schema: gradeResultSchema,
    maxTokens: 1500,
    mock: () => ({
      result:
        answerLength >= 40 ? ('pass' as const) : answerLength >= 20 ? ('partial' as const) : ('fail' as const),
      feedback:
        answerLength >= 40
          ? 'That answer gives enough evidence that the claim holds.'
          : answerLength >= 20
            ? 'Partly there. The claim is only partly supported.'
            : 'That answer does not support the claim yet.',
      missedPoints:
        answerLength >= 40
          ? []
          : ['State the core idea', 'Add one concrete example'],
      evidenceNote: `Answer (${answerLength} chars): ${input.answer.slice(0, 120)}`
    })
  })

  applyPlacementEvidence(
    db,
    node.id,
    grade.result,
    `Background verification: ${grade.evidenceNote}`
  )

  return {
    result: grade.result,
    feedback: grade.feedback,
    missedPoints: grade.missedPoints
  }
}

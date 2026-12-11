import { z } from 'zod'
import type {
  GoalAreaUpdateInput,
  GoalCreateInput,
  GoalFeedbackInput,
  GoalIntakeRequest,
  GoalIntakeResult,
  GoalMapRequest,
  GoalMapResult,
  GoalPlanRequest,
  GoalPlanSaveInput,
  IntakeResult,
  PlanResult,
  PlanCapability,
  TopicBrief
} from '../../shared/learning'
import type { PlanRequest, SavePlanInput } from '../../shared/learning'
import type {
  ProfileApplyInput,
  ProfileCaptureInput,
  ProfileChatInput,
  ProfileProposal,
  ProfileVerificationGradeInput
} from '../../shared/learning'

const identifier = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .transform((value) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '')
  )
  .pipe(
    z
      .string()
      .min(1)
      .regex(
        /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/,
        'Use lowercase letters, digits, dots, and hyphens only.'
      )
  )

export const destinationOptionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(3).max(160),
  impliedDepth: z.enum(['overview', 'working', 'deep'])
})

export const intakeQuestionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  text: z.string().trim().min(3).max(200),
  options: z.array(z.string().trim().min(1).max(120)).min(2).max(6)
})

export const intakeResultSchema: z.ZodType<IntakeResult> = z.object({
  topicTitle: z.string().trim().min(2).max(120),
  destinationOptions: z.array(destinationOptionSchema).min(2).max(3),
  questions: z.array(intakeQuestionSchema).length(3),
  assumptions: z.string().trim().min(3).max(300)
})

export const planCapabilitySchema: z.ZodType<PlanCapability> = z.object({
  id: identifier,
  label: z.string().trim().min(3).max(220),
  prereqs: z.array(identifier).max(12).default([]),
  related: z.array(identifier).max(12).default([])
})

export const planTestSchema = z.object({
  kind: z.string().trim().min(1).max(40).default('free-response'),
  prompt: z.string().trim().min(5).max(800),
  rubric: z.array(z.string().trim().min(1).max(300)).min(1).max(8)
})

export const planStepSchema = z.object({
  title: z.string().trim().min(2).max(140),
  capability: planCapabilitySchema,
  test: planTestSchema
})

export const planResultSchema: z.ZodType<PlanResult> = z
  .object({
    steps: z.array(planStepSchema).min(4).max(8)
  })
  .superRefine((value, context) => {
    const seen = new Set<string>()
    value.steps.forEach((step, index) => {
      if (seen.has(step.capability.id)) {
        context.addIssue({
          code: 'custom',
          path: ['steps', index, 'capability', 'id'],
          message: `Duplicate capability id: ${step.capability.id}`
        })
      }
      seen.add(step.capability.id)
    })
  })

export const answerSchema = z.object({
  questionId: z.string().trim().min(1).max(40),
  question: z.string().trim().min(1).max(200),
  answer: z.string().trim().min(1).max(400)
})

export const planRequestSchema: z.ZodType<PlanRequest> = z.object({
  topic: z.string().trim().min(2).max(500),
  intake: intakeResultSchema,
  destination: destinationOptionSchema,
  answers: z.array(answerSchema).min(1).max(6),
  sessionMinutes: z.number().int().min(5).max(240)
})

export const topicBriefSchema: z.ZodType<TopicBrief> = z.object({
  request: z.string().trim().min(2).max(500),
  topicTitle: z.string().trim().min(2).max(120),
  destination: destinationOptionSchema,
  answers: z.array(answerSchema).min(1).max(6),
  sessionMinutes: z.number().int().min(5).max(240),
  assumptions: z.string().trim().max(300),
  intake: intakeResultSchema
})

export const savePlanSchema: z.ZodType<SavePlanInput> = z.object({
  brief: topicBriefSchema,
  steps: z.array(planStepSchema).min(1).max(12)
})

export const gradeResultSchema = z.object({
  result: z.enum(['pass', 'partial', 'fail']),
  feedback: z.string().trim().min(1).max(1200),
  missedPoints: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  evidenceNote: z.string().trim().min(1).max(600)
})

export const writebackResultSchema = z.object({
  profileUpdates: z
    .array(
      z.object({
        field: z.string().trim().min(1).max(120),
        value: z.unknown(),
        reason: z.string().trim().max(300).optional()
      })
    )
    .max(10)
    .default([]),
  suggestedNodes: z
    .array(
      z.object({
        id: identifier,
        label: z.string().trim().min(3).max(220),
        prereqs: z.array(identifier).max(12).default([]),
        related: z.array(identifier).max(12).default([])
      })
    )
    .max(8)
    .default([]),
  planAdjustments: z
    .array(
      z.object({
        stepId: z.string().trim().min(1).max(120),
        action: z.enum(['skip', 'reorder', 'add']),
        reason: z.string().trim().min(1).max(300)
      })
    )
    .max(8)
    .default([])
})

export const diagnoseResultSchema = z
  .object({
    done: z.boolean().default(false),
    targetNodeId: identifier.or(z.literal('')).default(''),
    question: z.string().trim().max(800).default(''),
    rubric: z.array(z.string().trim().min(1).max(300)).max(8).default([])
  })
  .superRefine((value, context) => {
    if (value.done) return
    if (!value.targetNodeId) {
      context.addIssue({
        code: 'custom',
        path: ['targetNodeId'],
        message: 'Pick a target capability.'
      })
    }
    if (value.question.length < 5) {
      context.addIssue({
        code: 'custom',
        path: ['question'],
        message: 'Write a question of at least five characters.'
      })
    }
    if (value.rubric.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['rubric'],
        message: 'Provide at least one rubric point.'
      })
    }
  })

export const quickAskInputSchema: z.ZodType<
  import('../../shared/learning').QuickAskInput
> = z.object({
  requestId: z.string().min(1).max(120),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000)
      })
    )
    .max(20)
    .default([]),
  question: z.string().trim().min(1).max(4000)
})

export const quickCaptureRequestSchema: z.ZodType<
  import('../../shared/learning').QuickCaptureInput
> = z.object({
  question: z.string().trim().min(1).max(4000),
  answer: z.string().trim().min(1).max(20000)
})

export const quickCaptureSchema = z.object({
  topic: z.string().trim().max(120).default(''),
  capabilities: z
    .array(
      z.object({
        label: z.string().trim().min(3).max(220)
      })
    )
    .max(3)
    .default([])
})

const profileCapabilitySchema = z.object({
  label: z.string().trim().min(3).max(220),
  claim: z.enum(['pass', 'partial', 'fail']),
  evidence: z.string().trim().min(3).max(300),
  prereqs: z.array(z.string().trim().min(1).max(220)).max(6).default([])
})

const profileAreaSchema = z.object({
  title: z.string().trim().min(2).max(120),
  capabilities: z.array(profileCapabilitySchema).min(1).max(5)
})

export const profileProposalSchema: z.ZodType<ProfileProposal> = z
  .object({
    summary: z.string().trim().max(300).default(''),
    background: z.array(z.string().trim().min(2).max(200)).max(8).default([]),
    goals: z.array(z.string().trim().min(3).max(200)).max(5).default([]),
    areas: z.array(profileAreaSchema).max(4).default([])
  })
  .superRefine((value, context) => {
    const total = value.areas.reduce((sum, area) => sum + area.capabilities.length, 0)
    if (total > 20) {
      context.addIssue({
        code: 'custom',
        path: ['areas'],
        message: 'Keep the map to 20 capabilities or fewer.'
      })
    }

    const seenAreas = new Set<string>()
    for (const [areaIndex, area] of value.areas.entries()) {
      const areaKey = area.title.trim().toLowerCase()
      if (seenAreas.has(areaKey)) {
        context.addIssue({
          code: 'custom',
          path: ['areas', areaIndex, 'title'],
          message: `Duplicate area: ${area.title}`
        })
      }
      seenAreas.add(areaKey)

      const seenLabels = new Set<string>()
      for (const [capIndex, capability] of area.capabilities.entries()) {
        const labelKey = capability.label.trim().toLowerCase()
        if (seenLabels.has(labelKey)) {
          context.addIssue({
            code: 'custom',
            path: ['areas', areaIndex, 'capabilities', capIndex, 'label'],
            message: `Duplicate capability: ${capability.label}`
          })
        }
        seenLabels.add(labelKey)
      }
    }
  })

export const profileChatInputSchema: z.ZodType<ProfileChatInput> = z.object({
  requestId: z.string().min(1).max(120),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000)
      })
    )
    .max(40)
    .default([]),
  question: z.string().trim().min(1).max(4000)
})

export const profileCaptureInputSchema: z.ZodType<ProfileCaptureInput> = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(8000)
        })
      )
      .min(1)
      .max(40)
  })
  .superRefine((value, context) => {
    if (!value.messages.some((message) => message.role === 'user')) {
      context.addIssue({
        code: 'custom',
        path: ['messages'],
        message: 'The interview needs at least one learner answer.'
      })
    }
  })

export const profileApplySchema: z.ZodType<ProfileApplyInput> = z.object({
  proposal: profileProposalSchema
})

export const profileVerificationQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        nodeId: z.string().trim().min(1).max(200),
        prompt: z.string().trim().min(5).max(500),
        rubric: z.array(z.string().trim().min(1).max(200)).min(1).max(5)
      })
    )
    .max(5)
    .default([])
})

export const profileVerificationGradeSchema: z.ZodType<ProfileVerificationGradeInput> =
  z.object({
    nodeId: z.string().trim().min(1).max(200),
    prompt: z.string().trim().min(5).max(500),
    rubric: z.array(z.string().trim().min(1).max(200)).min(1).max(5),
    answer: z.string().trim().min(1).max(6000)
  })

export const recommendSuggestionSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  nodeIds: z.array(identifier).min(1).max(4),
  reason: z.string().trim().min(5).max(400),
  estimatedMinutes: z.number().int().min(10).max(60)
})

export const recommendResultSchema = z.object({
  suggestions: z.array(recommendSuggestionSchema).min(1).max(3)
})

export const applyWritebackSchema = z.object({
  topicSlug: z.string().trim().min(1).max(120),
  proposal: writebackResultSchema
})

export function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    .join('; ')
}

export const masteryStateSchema = z.enum(['unknown', 'seen', 'practiced', 'proven'])

export const goalLevelSchema = z.enum(['none', 'aware', 'working', 'deep'])
export const goalTargetLevelSchema = z.enum(['aware', 'working', 'deep'])
export const goalPrioritySchema = z.enum(['low', 'medium', 'high'])
export const goalScopeSchema = z.enum(['focused', 'broad'])
export const goalAreaStatusSchema = z.enum(['active', 'enough', 'ignored'])

export const searchSourceSchema = z.object({
  id: z.string().trim().min(1).max(200),
  source: z.enum([
    'wikipedia',
    'openalex',
    'crossref',
    'arxiv',
    'github',
    'stackexchange',
    'internetarchive',
    'openlibrary',
    'searxng'
  ]),
  title: z.string().trim().min(1).max(500),
  url: z.string().trim().min(1).max(2000),
  snippet: z.string().trim().max(2000).default(''),
  publishedAt: z.string().trim().max(80).nullable().optional(),
  engine: z.string().trim().max(80).nullable().optional()
})

export const goalMapAreaSchema = z.object({
  id: identifier,
  title: z.string().trim().min(3).max(120),
  why: z.string().trim().min(3).max(300),
  targetLevel: goalTargetLevelSchema,
  currentLevel: goalLevelSchema,
  priority: goalPrioritySchema
})

export const goalMapResultSchema: z.ZodType<GoalMapResult> = z.object({
  goalTitle: z.string().trim().min(2).max(160),
  scope: goalScopeSchema,
  areas: z.array(goalMapAreaSchema).min(3).max(9),
  assumptions: z.string().trim().max(500).default('')
})

const goalAnswerSchema = z.object({
  questionId: z.string().trim().min(1).max(40),
  question: z.string().trim().min(1).max(240),
  answers: z.array(z.string().trim().min(1).max(240)).min(1).max(8)
})

export const goalMapRequestSchema: z.ZodType<GoalMapRequest> = z.object({
  goal: z.string().trim().min(3).max(500),
  answers: z.array(goalAnswerSchema).min(1).max(8)
})

export const goalIntakeQuestionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  text: z.string().trim().min(5).max(240),
  kind: z.enum(['single', 'multi']),
  options: z.array(z.string().trim().min(1).max(120)).min(2).max(6)
})

export const goalIntakeResultSchema: z.ZodType<GoalIntakeResult> = z.object({
  goalTitle: z.string().trim().min(2).max(160),
  scope: goalScopeSchema,
  questions: z.array(goalIntakeQuestionSchema).min(3).max(5),
  assumptions: z.string().trim().max(500).default('')
})

export const goalIntakeRequestSchema: z.ZodType<GoalIntakeRequest> = z.object({
  goal: z.string().trim().min(3).max(500)
})

export const goalCreateSchema: z.ZodType<GoalCreateInput> = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).default(''),
  scope: goalScopeSchema,
  areas: z.array(goalMapAreaSchema).min(1).max(9),
  sources: z.array(searchSourceSchema).max(12).default([])
})

export const goalAreaUpdateSchema: z.ZodType<GoalAreaUpdateInput> = z.object({
  areaId: z.string().trim().min(1).max(200),
  patch: z
    .object({
      title: z.string().trim().min(3).max(120).optional(),
      why: z.string().trim().max(300).optional(),
      targetLevel: goalTargetLevelSchema.optional(),
      currentLevel: goalLevelSchema.optional(),
      priority: goalPrioritySchema.optional(),
      status: goalAreaStatusSchema.optional()
    })
    .default({})
})

export const goalFeedbackSchema: z.ZodType<GoalFeedbackInput> = z.object({
  goalId: z.string().trim().min(1).max(200),
  areaId: z.string().trim().min(1).max(200),
  action: z.enum(['enough', 'deeper', 'ignore', 'wrong', 'accept', 'skip']),
  note: z.string().trim().max(500).optional()
})

export const goalPlanRequestSchema: z.ZodType<GoalPlanRequest> = z.object({
  goalId: z.string().trim().min(1).max(200),
  areaId: z.string().trim().min(1).max(200),
  sessionMinutes: z.number().int().min(5).max(240).optional()
})

export const goalPlanResultSchema = z
  .object({
    steps: z.array(planStepSchema).min(2).max(8)
  })
  .superRefine((value, context) => {
    const seen = new Set<string>()
    value.steps.forEach((step, index) => {
      if (seen.has(step.capability.id)) {
        context.addIssue({
          code: 'custom',
          path: ['steps', index, 'capability', 'id'],
          message: `Duplicate capability id: ${step.capability.id}`
        })
      }
      seen.add(step.capability.id)
    })
  })

export const goalPlanSaveSchema: z.ZodType<GoalPlanSaveInput> = z.object({
  goalId: z.string().trim().min(1).max(200),
  areaId: z.string().trim().min(1).max(200),
  title: z.string().trim().min(2).max(160),
  steps: z.array(planStepSchema).min(1).max(8),
  sessionMinutes: z.number().int().min(5).max(240).optional(),
  sources: z.array(searchSourceSchema).max(12).default([])
})

import { app, ipcMain, shell } from 'electron'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import { IPC } from '../shared/ipc'
import {
  backupData,
  exportData,
  exportProgressData,
  resetData,
  restoreData
} from './data'
import { apiKeySchema, settingsSchema } from '../shared/schemas'
import { FALLBACK_MODELS } from '../shared/fallback-models'
import type {
  ApplyWritebackResult,
  GoalIntakeResponse,
  GoalMapResponse,
  GoalPlanResponse,
  GoalSnapshot,
  GoalSummary,
  IntakeResponse,
  LessonCompleteResponse,
  LessonGradeResult,
  LessonMessageResult,
  LessonSendResult,
  LessonSessionView,
  LessonWorkspace,
  KnowledgeDetail,
  KnowledgeSnapshot,
  PlacementAnswerResult,
  PlacementStartResult,
  PlacementStopResult,
  PlanResponse,
  ProfileApplyResult,
  ProfileCaptureResult,
  ProfileChatResult,
  ProfilePrepareVerificationResult,
  ProfileVerificationGradeResult,
  ProgressOverview,
  QuickAskResult,
  RecommendResult,
  ReviewGradeResult,
  ReviewQueue,
  ReviewSnoozeResult,
  SavePlanResponse,
  TopicSummary
} from '../shared/learning'
import type {
  AppInfo,
  DataActionResult,
  KeyStatus,
  MetricsRateResult,
  ModelsResult,
  PromptsResetResult,
  SaveResult,
  SearchKeyStatus,
  SearchTestResult,
  Settings,
  TestResult
} from '../shared/types'
import { runIntake, runPlan } from './ai/actions'
import { toAiError } from './ai/errors'
import { createProvider } from './ai/factory'
import { runGoalIntake, runGoalMap, runGoalPlan } from './ai/goals'
import { beginLesson, gradeLesson, sendLessonMessage } from './ai/lessons'
import { answerPlacement, startPlacement, stopPlacement } from './ai/placement'
import {
  captureProfile,
  chatProfile,
  gradeProfileVerification,
  prepareProfileVerification
} from './ai/profile'
import { askQuick, captureQuickAnswer } from './ai/quick'
import { getRecommendations } from './ai/recommend'
import { gradeReview } from './ai/reviews'
import {
  applyWritebackSchema,
  goalAreaUpdateSchema,
  goalCreateSchema,
  goalFeedbackSchema,
  goalIntakeRequestSchema,
  goalMapRequestSchema,
  goalPlanRequestSchema,
  goalPlanSaveSchema,
  masteryStateSchema,
  planRequestSchema,
  profileApplySchema,
  profileCaptureInputSchema,
  profileChatInputSchema,
  profileVerificationGradeSchema,
  quickAskInputSchema,
  quickCaptureRequestSchema,
  savePlanSchema
} from './ai/schemas'
import {
  addKnowledgeEdge,
  addKnowledgeNode,
  archiveKnowledgeNode,
  countKnowledgeNodes,
  deleteKnowledgeNode,
  knowledgeDetail,
  knowledgeSnapshot,
  markKnowledgeNode,
  removeKnowledgeEdge,
  setKnowledgeMastery,
  updateKnowledgeLabel
} from './store/knowledge'
import { clearApiKey, encryptionAvailable, hasApiKey, setApiKey } from './keys'
import { searchKeyStatus, setSearchKey, clearSearchKey } from './keys'
import { countPromptFiles, promptsTargetDir, resetPrompts } from './prompts'
import { runSearch } from './search'
import { dbInfo, getDataDir, getDb } from './store/db'
import {
  createGoal,
  goalSnapshot,
  listActiveGoalSummaries,
  recordGoalFeedback,
  updateGoalArea
} from './store/goals'
import {
  applyWriteback,
  completeLesson,
  getLessonWorkspace,
  listTopicSummaries,
  openLessonSession,
  setLessonMastery
} from './store/lessons'
import { saveGoalPlan, savePlan } from './store/plans'
import { applyProfileProposal, profileSnapshot, unverifiedClaims } from './store/profileInterview'
import { progressOverview, rateMetric } from './store/progress'
import { countDueReviews, listDueReviews, snoozeReview } from './store/reviews'
import { getSettings, setSettings } from './store/settings'

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function parseSettings(input: unknown): Settings {
  return input === undefined ? getSettings() : settingsSchema.parse(input)
}

function nodeSqliteAvailable(): boolean {
  const getBuiltin = (process as NodeJS.Process & { getBuiltinModule?: (id: string) => unknown })
    .getBuiltinModule
  const builtin = getBuiltin?.('node:sqlite') as { DatabaseSync?: unknown } | undefined
  return Boolean(builtin?.DatabaseSync)
}

export function registerIpc(): void {
  ipcMain.handle(IPC.settingsGet, (): Settings => getSettings())

  ipcMain.handle(IPC.settingsSet, (_event, input: unknown): SaveResult => {
    try {
      return { ok: true, settings: setSettings(input) }
    } catch (error) {
      return { ok: false, error: message(error) }
    }
  })

  ipcMain.handle(
    IPC.keyStatus,
    async (): Promise<KeyStatus> => ({
      hasKey: hasApiKey(),
      encryptionAvailable: await encryptionAvailable()
    })
  )

  ipcMain.handle(IPC.keySet, async (_event, input: unknown): Promise<SaveResult> => {
    try {
      await setApiKey(apiKeySchema.parse(input))
      return { ok: true }
    } catch (error) {
      return { ok: false, error: message(error) }
    }
  })

  ipcMain.handle(IPC.keyClear, (): SaveResult => {
    try {
      clearApiKey()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: message(error) }
    }
  })

  ipcMain.handle(IPC.providerModels, async (_event, input: unknown): Promise<ModelsResult> => {
    try {
      const settings = parseSettings(input)
      const provider = await createProvider(settings, { sessionId: randomUUID() })
      return { models: await provider.listModels() }
    } catch (error) {
      return { models: [...FALLBACK_MODELS], error: message(error) }
    }
  })

  ipcMain.handle(IPC.providerTest, async (_event, input: unknown): Promise<TestResult> => {
    const started = Date.now()

    try {
      const settings = parseSettings(input)
      const provider = await createProvider(settings, { requireKey: true, sessionId: randomUUID() })
      const model = settings.provider === 'mock' ? 'mock-1' : settings.model
      const response = await provider.chat({
        model,
        messages: [{ role: 'user', content: 'Reply with the single word: OK' }],
        maxTokens: 16,
        temperature: 0
      })

      return {
        ok: true,
        message: 'Connected',
        latencyMs: Date.now() - started,
        model,
        reply: response.text.trim().slice(0, 200)
      }
    } catch (error) {
      return { ok: false, message: message(error), latencyMs: Date.now() - started }
    }
  })

  ipcMain.handle(IPC.aiIntake, async (_event, input: unknown): Promise<IntakeResponse> => {
    try {
      const topic = z.string().trim().min(2).max(500).parse(input)
      const intake = await runIntake(getDb(), getSettings(), topic)
      return { ok: true, intake }
    } catch (error) {
      return { ok: false, error: toAiError(error) }
    }
  })

  ipcMain.handle(IPC.aiPlan, async (_event, input: unknown): Promise<PlanResponse> => {
    try {
      const request = planRequestSchema.parse(input)
      const plan = await runPlan(getDb(), getSettings(), request)
      return { ok: true, plan }
    } catch (error) {
      return { ok: false, error: toAiError(error) }
    }
  })

  ipcMain.handle(IPC.goalsActive, (_event, input: unknown): GoalSnapshot | null => {
    const goalId =
      input === undefined || input === null || input === ''
        ? undefined
        : z.string().trim().min(1).max(200).parse(input)
    return goalSnapshot(getDb(), goalId)
  })

  ipcMain.handle(IPC.goalsList, (): GoalSummary[] => listActiveGoalSummaries(getDb()))

  ipcMain.handle(IPC.goalsCreate, (_event, input: unknown): GoalSnapshot => {
    const parsed = goalCreateSchema.parse(input)
    const goal = createGoal(getDb(), parsed)
    return goalSnapshot(getDb(), goal.id) as GoalSnapshot
  })

  ipcMain.handle(IPC.goalsUpdateArea, (_event, input: unknown): GoalSnapshot => {
    const parsed = goalAreaUpdateSchema.parse(input)
    const goal = updateGoalArea(getDb(), parsed)
    return goalSnapshot(getDb(), goal.id) as GoalSnapshot
  })

  ipcMain.handle(IPC.goalsFeedback, (_event, input: unknown): GoalSnapshot => {
    const parsed = goalFeedbackSchema.parse(input)
    const goal = recordGoalFeedback(getDb(), parsed)
    return goalSnapshot(getDb(), goal.id) as GoalSnapshot
  })

  ipcMain.handle(
    IPC.goalsQuestions,
    async (_event, input: unknown): Promise<GoalIntakeResponse> => {
      try {
        const parsed = goalIntakeRequestSchema.parse(input)
        const result = await runGoalIntake(getDb(), getSettings(), parsed)
        return { ok: true, intake: result.intake, sources: result.sources }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.goalsGenerateMap,
    async (_event, input: unknown): Promise<GoalMapResponse> => {
      try {
        const parsed = goalMapRequestSchema.parse(input)
        const result = await runGoalMap(getDb(), getSettings(), parsed)
        return { ok: true, map: result.map, sources: result.sources }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.goalsPlan,
    async (_event, input: unknown): Promise<GoalPlanResponse> => {
      try {
        const parsed = goalPlanRequestSchema.parse(input)
        const result = await runGoalPlan(getDb(), getSettings(), parsed)
        return {
          ok: true,
          plan: result.plan,
          area: result.area,
          sources: result.sources
        }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(IPC.goalsSavePlan, (_event, input: unknown): SavePlanResponse => {
    try {
      const parsed = goalPlanSaveSchema.parse(input)
      const result = saveGoalPlan(getDb(), parsed)
      return {
        ok: true,
        topic: {
          slug: result.topic.slug,
          title: result.topic.title,
          stepCount: result.steps.length
        },
        warnings: result.warnings
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle(IPC.topicsSavePlan, (_event, input: unknown): SavePlanResponse => {
    try {
      const parsed = savePlanSchema.parse(input)
      const result = savePlan(getDb(), parsed)
      return {
        ok: true,
        topic: {
          slug: result.topic.slug,
          title: result.topic.title,
          stepCount: result.steps.length
        },
        warnings: result.warnings
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })

  ipcMain.handle(IPC.topicsList, (): TopicSummary[] => listTopicSummaries(getDb()))

  ipcMain.handle(
    IPC.lessonsWorkspace,
    (_event, input: unknown): LessonWorkspace | null => {
      const slug = z.string().trim().min(1).max(120).parse(input)
      return getLessonWorkspace(getDb(), slug)
    }
  )

  ipcMain.handle(
    IPC.lessonsOpen,
    (_event, slugInput: unknown, stepInput: unknown): LessonSessionView => {
      const slug = z.string().trim().min(1).max(120).parse(slugInput)
      const stepId = z.string().trim().min(1).max(200).parse(stepInput)
      return openLessonSession(getDb(), slug, stepId)
    }
  )

  ipcMain.handle(
    IPC.lessonsBegin,
    async (event, input: unknown): Promise<LessonMessageResult> => {
      try {
        const sessionId = z.string().min(1).max(120).parse(input)
        const message = await beginLesson(getDb(), getSettings(), sessionId, (delta) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(IPC.lessonDelta, { sessionId, delta })
          }
        })
        return { ok: true, message }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.lessonsSend,
    async (
      event,
      sessionInput: unknown,
      contentInput: unknown
    ): Promise<LessonSendResult> => {
      try {
        const sessionId = z.string().min(1).max(120).parse(sessionInput)
        const content = z.string().trim().min(1).max(8000).parse(contentInput)
        const result = await sendLessonMessage(
          getDb(),
          getSettings(),
          sessionId,
          content,
          (delta) => {
            if (!event.sender.isDestroyed()) {
              event.sender.send(IPC.lessonDelta, { sessionId, delta })
            }
          }
        )
        return { ok: true, ...result }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.lessonsGrade,
    async (
      _event,
      sessionInput: unknown,
      answerInput: unknown
    ): Promise<LessonGradeResult> => {
      try {
        const sessionId = z.string().min(1).max(120).parse(sessionInput)
        const answer = z.string().trim().min(1).max(8000).parse(answerInput)
        const result = await gradeLesson(getDb(), getSettings(), sessionId, answer)
        return {
          ok: true,
          grade: result.grade,
          writeback: result.writeback,
          writebackSources: result.writebackSources
        }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.lessonsComplete,
    (_event, input: unknown): LessonCompleteResponse => {
      try {
        const sessionId = z.string().min(1).max(120).parse(input)
        return completeLesson(getDb(), sessionId)
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.lessonsSetMastery,
    (_event, sessionInput: unknown, stateInput: unknown): LessonCompleteResponse => {
      try {
        const sessionId = z.string().min(1).max(120).parse(sessionInput)
        const state = masteryStateSchema.parse(stateInput)
        return setLessonMastery(getDb(), sessionId, state)
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.lessonsApplyWriteback,
    (_event, input: unknown): ApplyWritebackResult => {
      try {
        const parsed = applyWritebackSchema.parse(input)
        return applyWriteback(getDb(), parsed)
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }
  )

  ipcMain.handle(IPC.reviewsDue, (): ReviewQueue => listDueReviews(getDb()))

  ipcMain.handle(IPC.reviewsCount, (): number => countDueReviews(getDb()))

  ipcMain.handle(
    IPC.reviewsGrade,
    async (
      _event,
      nodeInput: unknown,
      answerInput: unknown
    ): Promise<ReviewGradeResult> => {
      try {
        const nodeId = z.string().min(1).max(200).parse(nodeInput)
        const answer = z.string().trim().min(1).max(8000).parse(answerInput)
        const review = await gradeReview(getDb(), getSettings(), nodeId, answer)
        return { ok: true, review }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.reviewsSnooze,
    (_event, nodeInput: unknown, daysInput: unknown): ReviewSnoozeResult => {
      try {
        const nodeId = z.string().min(1).max(200).parse(nodeInput)
        const days = z.number().int().min(1).max(30).default(3).parse(daysInput)
        return { ok: true, ...snoozeReview(getDb(), nodeId, days) }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }
  )

  const knowledgeFiltersSchema = z
    .object({
      topicSlug: z.string().max(120).optional(),
      status: z.string().max(40).optional(),
      mastery: masteryStateSchema.or(z.literal('all')).optional(),
      search: z.string().max(200).optional(),
      dueOnly: z.boolean().optional()
    })
    .default({})

  const knowledgeNodeSchema = z.string().min(1).max(200)
  const knowledgeLabelSchema = z.string().trim().min(3).max(220)
  const knowledgeMarkSchema = z.enum(['pass', 'partial', 'fail'])
  const knowledgeEdgeKindSchema = z.enum(['prereq', 'related'])
  const knowledgeAddNodeSchema = z.object({
    label: z.string().trim().min(3).max(220),
    topicSlug: z.string().trim().min(1).max(120),
    prereqId: z.string().min(1).max(200).nullable().optional(),
    relatedId: z.string().min(1).max(200).nullable().optional()
  })

  ipcMain.handle(IPC.knowledgeCount, (): number => countKnowledgeNodes(getDb()))

  ipcMain.handle(IPC.recommendGet, (_event, forceInput: unknown): Promise<RecommendResult> => {
    return getRecommendations(getDb(), getSettings(), forceInput === true)
  })

  ipcMain.handle(IPC.knowledgeList, (_event, input: unknown): KnowledgeSnapshot => {
    return knowledgeSnapshot(getDb(), knowledgeFiltersSchema.parse(input ?? {}))
  })

  ipcMain.handle(IPC.knowledgeDetail, (_event, input: unknown): KnowledgeDetail | null => {
    return knowledgeDetail(getDb(), knowledgeNodeSchema.parse(input))
  })

  ipcMain.handle(
    IPC.knowledgeUpdateLabel,
    (_event, nodeInput: unknown, labelInput: unknown): KnowledgeDetail => {
      return updateKnowledgeLabel(
        getDb(),
        knowledgeNodeSchema.parse(nodeInput),
        knowledgeLabelSchema.parse(labelInput)
      )
    }
  )

  ipcMain.handle(
    IPC.knowledgeMark,
    (_event, nodeInput: unknown, resultInput: unknown): KnowledgeDetail => {
      return markKnowledgeNode(
        getDb(),
        knowledgeNodeSchema.parse(nodeInput),
        knowledgeMarkSchema.parse(resultInput)
      )
    }
  )

  ipcMain.handle(
    IPC.knowledgeSetMastery,
    (_event, nodeInput: unknown, stateInput: unknown): KnowledgeDetail => {
      return setKnowledgeMastery(
        getDb(),
        knowledgeNodeSchema.parse(nodeInput),
        masteryStateSchema.parse(stateInput)
      )
    }
  )

  ipcMain.handle(IPC.knowledgeAddNode, (_event, input: unknown): KnowledgeDetail => {
    return addKnowledgeNode(getDb(), knowledgeAddNodeSchema.parse(input))
  })

  ipcMain.handle(
    IPC.knowledgeAddEdge,
    (
      _event,
      fromInput: unknown,
      toInput: unknown,
      kindInput: unknown
    ): KnowledgeDetail => {
      return addKnowledgeEdge(
        getDb(),
        knowledgeNodeSchema.parse(fromInput),
        knowledgeNodeSchema.parse(toInput),
        knowledgeEdgeKindSchema.parse(kindInput)
      )
    }
  )

  ipcMain.handle(
    IPC.knowledgeRemoveEdge,
    (
      _event,
      fromInput: unknown,
      toInput: unknown,
      kindInput: unknown
    ): KnowledgeDetail => {
      return removeKnowledgeEdge(
        getDb(),
        knowledgeNodeSchema.parse(fromInput),
        knowledgeNodeSchema.parse(toInput),
        knowledgeEdgeKindSchema.parse(kindInput)
      )
    }
  )

  ipcMain.handle(IPC.knowledgeArchive, (_event, input: unknown): void => {
    archiveKnowledgeNode(getDb(), knowledgeNodeSchema.parse(input))
  })

  ipcMain.handle(IPC.knowledgeDelete, (_event, input: unknown): void => {
    deleteKnowledgeNode(getDb(), knowledgeNodeSchema.parse(input))
  })

  ipcMain.handle(
    IPC.placementStart,
    async (_event, input: unknown): Promise<PlacementStartResult> => {
      try {
        const topicSlug = z.string().trim().min(1).max(120).parse(input)
        return await startPlacement(getDb(), getSettings(), topicSlug)
      } catch (error) {
        return { ok: false, error: toAiError(error).message }
      }
    }
  )

  ipcMain.handle(
    IPC.placementAnswer,
    async (
      _event,
      sessionInput: unknown,
      answerInput: unknown
    ): Promise<PlacementAnswerResult> => {
      try {
        const sessionId = z.string().min(1).max(120).parse(sessionInput)
        const answer = z.string().trim().min(1).max(8000).parse(answerInput)
        return await answerPlacement(getDb(), getSettings(), sessionId, answer)
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(IPC.placementStop, (_event, input: unknown): PlacementStopResult => {
    const sessionId = z.string().min(1).max(120).parse(input)
    return stopPlacement(sessionId)
  })

  ipcMain.handle(
    IPC.quickAsk,
    async (event, input: unknown): Promise<QuickAskResult> => {
      try {
        const parsed = quickAskInputSchema.parse(input)
        const result = await askQuick(getDb(), getSettings(), parsed, (delta) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(IPC.quickDelta, {
              requestId: parsed.requestId,
              delta
            })
          }
        })
        return { ok: true, message: result.message, sources: result.sources }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(IPC.quickCapture, async (_event, input: unknown) => {
    const parsed = quickCaptureRequestSchema.parse(input)
    return captureQuickAnswer(getDb(), getSettings(), parsed)
  })

  ipcMain.handle(IPC.profileGet, (): ReturnType<typeof profileSnapshot> => {
    return profileSnapshot(getDb())
  })

  ipcMain.handle(
    IPC.profileChat,
    async (event, input: unknown): Promise<ProfileChatResult> => {
      try {
        const parsed = profileChatInputSchema.parse(input)
        const message = await chatProfile(getDb(), getSettings(), parsed, (delta) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(IPC.profileDelta, {
              requestId: parsed.requestId,
              delta
            })
          }
        })
        return { ok: true, message }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.profileCapture,
    async (_event, input: unknown): Promise<ProfileCaptureResult> => {
      try {
        const parsed = profileCaptureInputSchema.parse(input)
        const proposal = await captureProfile(getDb(), getSettings(), parsed.messages)
        return { ok: true, proposal }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.profileApply,
    async (_event, input: unknown): Promise<ProfileApplyResult> => {
      try {
        const parsed = profileApplySchema.parse(input)
        const applied = applyProfileProposal(getDb(), parsed.proposal)

        let verification: Awaited<ReturnType<typeof prepareProfileVerification>> = []
        let warning: string | null = null

        try {
          verification = await prepareProfileVerification(
            getSettings(),
            applied.claims
          )
        } catch (error) {
          warning = error instanceof Error ? error.message : String(error)
        }

        return {
          ok: true,
          profile: applied.profile,
          added: applied.added,
          merged: applied.merged,
          verification,
          warning
        }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        }
      }
    }
  )

  ipcMain.handle(
    IPC.profilePrepareVerification,
    async (): Promise<ProfilePrepareVerificationResult> => {
      try {
        const questions = await prepareProfileVerification(
          getSettings(),
          unverifiedClaims(getDb())
        )
        return { ok: true, questions }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        }
      }
    }
  )

  ipcMain.handle(
    IPC.profileGradeVerification,
    async (_event, input: unknown): Promise<ProfileVerificationGradeResult> => {
      try {
        const parsed = profileVerificationGradeSchema.parse(input)
        const grade = await gradeProfileVerification(getDb(), getSettings(), parsed)
        return { ok: true, grade }
      } catch (error) {
        return { ok: false, error: toAiError(error) }
      }
    }
  )

  ipcMain.handle(IPC.metricsOverview, (): ProgressOverview => progressOverview(getDb()))

  ipcMain.handle(
    IPC.metricsRate,
    (_event, metricInput: unknown, ratingInput: unknown, noteInput: unknown): MetricsRateResult => {
      try {
        const metricId = z.number().int().positive().parse(metricInput)
        const rating = z.number().int().min(1).max(5).parse(ratingInput)
        const note = z.string().max(500).default('').parse(noteInput)
        rateMetric(getDb(), metricId, rating, note)
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        }
      }
    }
  )

  ipcMain.handle(IPC.metricsExport, (): DataActionResult => exportProgressData())

  ipcMain.handle(IPC.dataExport, (): DataActionResult => exportData())
  ipcMain.handle(IPC.dataBackup, (): DataActionResult => backupData())
  ipcMain.handle(IPC.dataRestore, (): Promise<DataActionResult> => restoreData())
  ipcMain.handle(IPC.dataReset, (): DataActionResult => resetData())

  ipcMain.handle(
    IPC.searchTest,
    async (_event, input: unknown, settingsInput: unknown): Promise<SearchTestResult> => {
      try {
        const query =
          typeof input === 'string' && input.trim().length > 0
            ? input.trim().slice(0, 500)
            : 'JavaScript closures'
        const settings =
          settingsInput === undefined
            ? getSettings()
            : settingsSchema.parse(settingsInput)
        const bundle = await runSearch(getDb(), { ...settings, searchEnabled: true }, {
          action: 'quick',
          query,
          maxPerSource: 2,
          maxSources: 6,
          force: true
        })
        return { ok: true, sources: bundle.sources, errors: bundle.errors }
      } catch (error) {
        return { ok: false, error: message(error) }
      }
    }
  )

  ipcMain.handle(IPC.searchKeysStatus, (): Promise<SearchKeyStatus> => searchKeyStatus())

  ipcMain.handle(
    IPC.searchKeySet,
    async (_event, providerInput: unknown, keyInput: unknown): Promise<SaveResult> => {
      try {
        const provider = z.enum(['github', 'stackexchange']).parse(providerInput)
        const key = z.string().trim().min(1).max(500).parse(keyInput)
        await setSearchKey(provider, key)
        return { ok: true }
      } catch (error) {
        return { ok: false, error: message(error) }
      }
    }
  )

  ipcMain.handle(
    IPC.searchKeyClear,
    async (_event, providerInput: unknown): Promise<SaveResult> => {
      try {
        const provider = z.enum(['github', 'stackexchange']).parse(providerInput)
        await clearSearchKey(provider)
        return { ok: true }
      } catch (error) {
        return { ok: false, error: message(error) }
      }
    }
  )

  ipcMain.handle(IPC.appInfo, (): AppInfo => {
    const info = dbInfo()

    return {
      version: app.getVersion(),
      electron: process.versions.electron ?? '',
      node: process.versions.node,
      chrome: process.versions.chrome ?? '',
      platform: `${process.platform}-${process.arch}`,
      dataDir: getDataDir(),
      dbPath: info.path,
      dbVersion: info.version,
      dbTables: info.tables,
      sqliteDriver: 'node:sqlite',
      nodeSqlite: nodeSqliteAvailable(),
      promptsDir: promptsTargetDir(),
      promptCount: countPromptFiles()
    }
  })

  ipcMain.handle(IPC.appResetPrompts, (): PromptsResetResult => {
    try {
      const result = resetPrompts()
      return { ok: true, count: result.count }
    } catch (error) {
      return { ok: false, error: message(error) }
    }
  })

  ipcMain.handle(IPC.appOpenDataFolder, async (): Promise<void> => {
    await shell.openPath(getDataDir())
  })
}

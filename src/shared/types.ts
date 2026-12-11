import type {
  AddKnowledgeNodeInput,
  ApplyWritebackInput,
  ApplyWritebackResult,
  GoalAreaUpdateInput,
  GoalCreateInput,
  GoalFeedbackInput,
  GoalIntakeRequest,
  GoalIntakeResponse,
  GoalMapRequest,
  GoalMapResponse,
  GoalPlanRequest,
  GoalPlanResponse,
  GoalPlanSaveInput,
  GoalSnapshot,
  GoalSummary,
  IntakeResponse,
  KnowledgeDetail,
  KnowledgeFilters,
  KnowledgeSnapshot,
  LessonCompleteResponse,
  LessonDeltaEvent,
  LessonGradeResult,
  LessonMessageResult,
  LessonSendResult,
  LessonSessionView,
  LessonWorkspace,
  MasteryState,
  PlacementAnswerResult,
  PlacementStartResult,
  PlacementStopResult,
  PlanRequest,
  PlanResponse,
  ProfileApplyInput,
  ProfileApplyResult,
  ProfileCaptureInput,
  ProfileCaptureResult,
  ProfileChatInput,
  ProfileChatResult,
  ProfileDeltaEvent,
  ProfilePrepareVerificationResult,
  ProfileSnapshot,
  ProfileVerificationGradeInput,
  ProfileVerificationGradeResult,
  ProgressOverview,
  QuickAdded,
  QuickAskInput,
  QuickAskResult,
  QuickCaptureInput,
  QuickDeltaEvent,
  RecommendResult,
  ReviewGradeResult,
  ReviewQueue,
  ReviewSnoozeResult,
  SavePlanInput,
  SavePlanResponse,
  SearchSource,
  FreeSearchSourceId,
  TopicSummary
} from './learning'
import { DEFAULT_SEARCH_SOURCES } from './search'

export type ProviderId = 'opencode-go' | 'openai-compatible' | 'mock'
export type SearchBackend = 'sources' | 'searxng'

export interface Settings {
  provider: ProviderId
  baseUrl: string
  model: string
  streaming: boolean
  explanationStyle: 'examples-first' | 'theory-first'
  correctionTone: 'gentle' | 'direct'
  defaultSessionMinutes: number
  searchEnabled: boolean
  searchBackend: SearchBackend
  searchSources: FreeSearchSourceId[]
  searxngUrl: string
  searchRelevanceCheck: boolean
  searchContactEmail: string
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'opencode-go',
  baseUrl: 'https://opencode.ai/inference/go/openai/v1',
  model: 'deepseek-v4.1-flash',
  streaming: true,
  explanationStyle: 'examples-first',
  correctionTone: 'direct',
  defaultSessionMinutes: 30,
  searchEnabled: true,
  searchBackend: 'sources',
  searchSources: [...DEFAULT_SEARCH_SOURCES],
  searxngUrl: 'http://127.0.0.1:8080',
  searchRelevanceCheck: true,
  searchContactEmail: ''
}

export type SearchKeyProvider = 'github' | 'stackexchange'

export interface SearchKeyStatus {
  github: boolean
  stackexchange: boolean
  encryptionAvailable: boolean
}

export type SearchTestResult =
  | { ok: true; sources: SearchSource[]; errors: string[] }
  | { ok: false; error: string }

export interface ModelInfo {
  id: string
  name: string
  context?: number
  structuredOutput?: boolean
}

export interface KeyStatus {
  hasKey: boolean
  encryptionAvailable: boolean
}

export interface AppInfo {
  version: string
  electron: string
  node: string
  chrome: string
  platform: string
  dataDir: string
  dbPath: string
  dbVersion: number
  dbTables: number
  sqliteDriver: string
  nodeSqlite: boolean
  promptsDir: string
  promptCount: number
}

export interface TestResult {
  ok: boolean
  message: string
  latencyMs?: number
  model?: string
  reply?: string
}

export interface ModelsResult {
  models: ModelInfo[]
  error?: string
}

export interface SaveResult {
  ok: boolean
  error?: string
  settings?: Settings
}

export type DataActionResult = { ok: true; path?: string } | { ok: false; error: string }

export type PromptsResetResult = { ok: true; count: number } | { ok: false; error: string }

export type MetricsRateResult = { ok: true } | { ok: false; error: string }

export interface Api {
  settings: {
    get(): Promise<Settings>
    set(settings: Settings): Promise<SaveResult>
  }
  key: {
    status(): Promise<KeyStatus>
    set(key: string): Promise<SaveResult>
    clear(): Promise<SaveResult>
  }
  provider: {
    models(settings?: Settings): Promise<ModelsResult>
    test(settings?: Settings): Promise<TestResult>
  }
  ai: {
    intake(topic: string): Promise<IntakeResponse>
    plan(input: PlanRequest): Promise<PlanResponse>
  }
  goals: {
    list(): Promise<GoalSummary[]>
    active(goalId?: string): Promise<GoalSnapshot | null>
    create(input: GoalCreateInput): Promise<GoalSnapshot>
    updateArea(input: GoalAreaUpdateInput): Promise<GoalSnapshot>
    feedback(input: GoalFeedbackInput): Promise<GoalSnapshot>
    questions(input: GoalIntakeRequest): Promise<GoalIntakeResponse>
    generateMap(input: GoalMapRequest): Promise<GoalMapResponse>
    plan(input: GoalPlanRequest): Promise<GoalPlanResponse>
    savePlan(input: GoalPlanSaveInput): Promise<SavePlanResponse>
  }
  topics: {
    list(): Promise<TopicSummary[]>
    savePlan(input: SavePlanInput): Promise<SavePlanResponse>
  }
  lessons: {
    workspace(slug: string): Promise<LessonWorkspace | null>
    open(slug: string, stepId: string): Promise<LessonSessionView>
    begin(sessionId: string): Promise<LessonMessageResult>
    send(sessionId: string, content: string): Promise<LessonSendResult>
    grade(sessionId: string, answer: string): Promise<LessonGradeResult>
    complete(sessionId: string): Promise<LessonCompleteResponse>
    setMastery(sessionId: string, state: MasteryState): Promise<LessonCompleteResponse>
    applyWriteback(input: ApplyWritebackInput): Promise<ApplyWritebackResult>
    onDelta(callback: (event: LessonDeltaEvent) => void): () => void
  }
  reviews: {
    due(): Promise<ReviewQueue>
    count(): Promise<number>
    grade(nodeId: string, answer: string): Promise<ReviewGradeResult>
    snooze(nodeId: string, days?: number): Promise<ReviewSnoozeResult>
  }
  knowledge: {
    count(): Promise<number>
    list(filters: KnowledgeFilters): Promise<KnowledgeSnapshot>
    detail(nodeId: string): Promise<KnowledgeDetail | null>
    updateLabel(nodeId: string, label: string): Promise<KnowledgeDetail>
    mark(nodeId: string, result: 'pass' | 'partial' | 'fail'): Promise<KnowledgeDetail>
    setMastery(nodeId: string, state: MasteryState): Promise<KnowledgeDetail>
    addNode(input: AddKnowledgeNodeInput): Promise<KnowledgeDetail>
    addEdge(
      fromId: string,
      toId: string,
      kind: 'prereq' | 'related'
    ): Promise<KnowledgeDetail>
    removeEdge(
      fromId: string,
      toId: string,
      kind: 'prereq' | 'related'
    ): Promise<KnowledgeDetail>
    archive(nodeId: string): Promise<void>
    delete(nodeId: string): Promise<void>
  }
  placement: {
    start(topicSlug: string): Promise<PlacementStartResult>
    answer(sessionId: string, answer: string): Promise<PlacementAnswerResult>
    stop(sessionId: string): Promise<PlacementStopResult>
  }
  recommend: {
    get(force?: boolean): Promise<RecommendResult>
  }
  metrics: {
    overview(): Promise<ProgressOverview>
    rate(metricId: number, rating: number, note: string): Promise<MetricsRateResult>
    export(): Promise<DataActionResult>
  }
  quick: {
    ask(input: QuickAskInput): Promise<QuickAskResult>
    capture(input: QuickCaptureInput): Promise<QuickAdded[]>
    onDelta(callback: (event: QuickDeltaEvent) => void): () => void
  }
  profile: {
    get(): Promise<ProfileSnapshot>
    chat(input: ProfileChatInput): Promise<ProfileChatResult>
    capture(input: ProfileCaptureInput): Promise<ProfileCaptureResult>
    apply(input: ProfileApplyInput): Promise<ProfileApplyResult>
    prepareVerification(): Promise<ProfilePrepareVerificationResult>
    gradeVerification(
      input: ProfileVerificationGradeInput
    ): Promise<ProfileVerificationGradeResult>
    onDelta(callback: (event: ProfileDeltaEvent) => void): () => void
  }
  search: {
    test(query?: string, settings?: Settings): Promise<SearchTestResult>
    keys(): Promise<SearchKeyStatus>
    setKey(provider: SearchKeyProvider, key: string): Promise<SaveResult>
    clearKey(provider: SearchKeyProvider): Promise<SaveResult>
  }
  data: {
    export(): Promise<DataActionResult>
    backup(): Promise<DataActionResult>
    restore(): Promise<DataActionResult>
    reset(): Promise<DataActionResult>
  }
  app: {
    info(): Promise<AppInfo>
    resetPrompts(): Promise<PromptsResetResult>
    openDataFolder(): Promise<void>
  }
}

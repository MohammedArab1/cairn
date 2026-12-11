export type ImpliedDepth = 'overview' | 'working' | 'deep'

export type MasteryState = 'unknown' | 'seen' | 'practiced' | 'proven'

export type SearchSourceId =
  | 'wikipedia'
  | 'openalex'
  | 'crossref'
  | 'arxiv'
  | 'github'
  | 'stackexchange'
  | 'internetarchive'
  | 'openlibrary'
  | 'searxng'

export type FreeSearchSourceId = Exclude<SearchSourceId, 'searxng'>

export interface SearchSource {
  id: string
  source: SearchSourceId
  title: string
  url: string
  snippet: string
  publishedAt?: string | null
  engine?: string | null
}

export interface SearchBundle {
  query: string
  sources: SearchSource[]
  errors: string[]
  fetchedAt: string
}

export type GoalScope = 'focused' | 'broad'
export type GoalLevel = 'none' | 'aware' | 'working' | 'deep'
export type GoalTargetLevel = 'aware' | 'working' | 'deep'
export type GoalPriority = 'low' | 'medium' | 'high'
export type GoalAreaStatus = 'active' | 'enough' | 'ignored'
export type GoalStatus = 'active' | 'archived' | 'completed'

export interface GoalArea {
  id: string
  goalId: string
  title: string
  why: string
  targetLevel: GoalTargetLevel
  currentLevel: GoalLevel
  priority: GoalPriority
  status: GoalAreaStatus
  source: 'ai' | 'user'
  position: number
  createdAt: string
  updatedAt: string
}

export interface Goal {
  id: string
  title: string
  description: string
  scope: GoalScope
  status: GoalStatus
  areas: GoalArea[]
  sources: SearchSource[]
  createdAt: string
  updatedAt: string
}

export interface MasteryEvent {
  id: number
  nodeId: string
  state: MasteryState
  source: string
  note: string | null
  sessionId: string | null
  createdAt: string
}

export interface GoalMasteryCounts {
  unknown: number
  seen: number
  practiced: number
  proven: number
}

export interface GoalSnapshot {
  goal: Goal
  gaps: GoalArea[]
  nextGap: GoalArea | null
  mastery: GoalMasteryCounts
  lessons: TopicSummary[]
}

export interface GoalMapAreaDraft {
  id: string
  title: string
  why: string
  targetLevel: GoalTargetLevel
  currentLevel: GoalLevel
  priority: GoalPriority
}

export interface GoalIntakeQuestion {
  id: string
  text: string
  kind: 'single' | 'multi'
  options: string[]
}

export interface GoalIntakeResult {
  goalTitle: string
  scope: GoalScope
  questions: GoalIntakeQuestion[]
  assumptions: string
}

export interface GoalIntakeRequest {
  goal: string
}

export interface GoalAnswer {
  questionId: string
  question: string
  answers: string[]
}

export type GoalIntakeResponse =
  | { ok: true; intake: GoalIntakeResult; sources: SearchSource[] }
  | { ok: false; error: AiError }

export interface GoalSummary {
  id: string
  title: string
  description: string
  scope: GoalScope
  areaCount: number
  gapCount: number
  nextGapTitle: string | null
  updatedAt: string
}

export interface GoalMapRequest {
  goal: string
  answers: GoalAnswer[]
}

export interface GoalMapResult {
  goalTitle: string
  scope: GoalScope
  areas: GoalMapAreaDraft[]
  assumptions: string
}

export type GoalMapResponse =
  | { ok: true; map: GoalMapResult; sources: SearchSource[] }
  | { ok: false; error: AiError }

export interface GoalCreateInput {
  title: string
  description: string
  scope: GoalScope
  areas: GoalMapAreaDraft[]
  sources?: SearchSource[]
}

export interface GoalAreaUpdateInput {
  areaId: string
  patch: Partial<
    Pick<
      GoalArea,
      'title' | 'why' | 'targetLevel' | 'currentLevel' | 'priority' | 'status'
    >
  >
}

export interface GoalFeedbackInput {
  goalId: string
  areaId: string
  action: 'enough' | 'deeper' | 'ignore' | 'wrong' | 'accept' | 'skip'
  note?: string
}

export interface GoalPlanRequest {
  goalId: string
  areaId: string
  sessionMinutes?: number
}

export type GoalPlanResponse =
  | { ok: true; plan: PlanResult; area: GoalArea; sources: SearchSource[] }
  | { ok: false; error: AiError }

export interface GoalPlanSaveInput {
  goalId: string
  areaId: string
  title: string
  steps: PlanStepDraft[]
  sessionMinutes?: number
  sources?: SearchSource[]
}

export interface LessonCompleteResult {
  ok: true
  stepStatus: string
  masteryState: MasteryState
  areaLevel: GoalLevel | null
}

export type LessonCompleteResponse =
  | LessonCompleteResult
  | { ok: false; error: AiError }

export type ReviewSnoozeResult =
  | { ok: true; nextReviewAt: string }
  | { ok: false; error: string }

export interface DestinationOption {
  id: string
  label: string
  impliedDepth: ImpliedDepth
}

export interface IntakeQuestion {
  id: string
  text: string
  options: string[]
}

export interface IntakeResult {
  topicTitle: string
  destinationOptions: DestinationOption[]
  questions: IntakeQuestion[]
  assumptions: string
}

export interface IntakeAnswer {
  questionId: string
  question: string
  answer: string
}

export interface PlanTest {
  kind: string
  prompt: string
  rubric: string[]
}

export interface PlanCapability {
  id: string
  label: string
  prereqs: string[]
  related: string[]
}

export interface PlanStepDraft {
  title: string
  capability: PlanCapability
  test: PlanTest
}

export interface PlanResult {
  steps: PlanStepDraft[]
}

export interface TopicBrief {
  request: string
  topicTitle: string
  destination: DestinationOption
  answers: IntakeAnswer[]
  sessionMinutes: number
  assumptions: string
  intake: IntakeResult
}

export interface PlanRequest {
  topic: string
  intake: IntakeResult
  destination: DestinationOption
  answers: IntakeAnswer[]
  sessionMinutes: number
}

export interface SavePlanInput {
  brief: TopicBrief
  steps: PlanStepDraft[]
}

export type AiErrorCode = 'no_key' | 'provider' | 'invalid_json' | 'invalid_shape' | 'unknown'

export interface AiError {
  code: AiErrorCode
  message: string
  detail?: string
}

export type IntakeResponse = { ok: true; intake: IntakeResult } | { ok: false; error: AiError }

export type PlanResponse = { ok: true; plan: PlanResult } | { ok: false; error: AiError }

export interface SavedTopic {
  slug: string
  title: string
  stepCount: number
}

export type SavePlanResponse =
  | { ok: true; topic: SavedTopic; warnings: string[] }
  | { ok: false; error: string }

export interface TopicSummary {
  slug: string
  title: string
  status: string
  stepCount: number
  passedCount: number
  activeStepId: string | null
  createdAt: string
  goalId?: string | null
  areaId?: string | null
}

export interface LessonStep {
  id: string
  position: number
  title: string
  capabilityId: string | null
  status: string
  masteryState: MasteryState
  test: PlanTest
}

export interface LessonMessage {
  id: number
  role: 'user' | 'assistant' | 'system'
  content: string
  sources: SearchSource[]
  createdAt: string
}

export interface LessonWorkspace {
  topic: { slug: string; title: string }
  steps: LessonStep[]
  activeStepId: string | null
  progress: { passed: number; total: number }
  masteryCounts: Record<MasteryState, number>
}

export interface LessonSessionView {
  sessionId: string
  topic: { slug: string; title: string }
  step: LessonStep
  messages: LessonMessage[]
}

export type LessonMessageResult =
  | { ok: true; message: LessonMessage }
  | { ok: false; error: AiError }

export type LessonSendResult =
  | { ok: true; userMessage: LessonMessage; assistantMessage: LessonMessage }
  | { ok: false; error: AiError }

export interface GradePayload {
  result: 'pass' | 'partial' | 'fail'
  feedback: string
  missedPoints: string[]
  evidenceNote: string
  firstAttempt: boolean
  stepStatus: string
  masteryState: MasteryState
  metricId: number
}

export interface WritebackProposal {
  profileUpdates: Array<{ field: string; value: unknown; reason?: string }>
  suggestedNodes: Array<{
    id: string
    label: string
    prereqs: string[]
    related: string[]
  }>
  planAdjustments: Array<{ stepId: string; action: string; reason: string }>
}

export type LessonGradeResult =
  | {
      ok: true
      grade: GradePayload
      writeback: WritebackProposal | null
      writebackSources: SearchSource[]
    }
  | { ok: false; error: AiError }

export interface ApplyWritebackInput {
  topicSlug: string
  proposal: WritebackProposal
}

export type ApplyWritebackResult =
  | { ok: true; applied: number; warnings: string[] }
  | { ok: false; error: string }

export interface LessonDeltaEvent {
  sessionId: string
  delta: string
}

export interface ReviewItem {
  nodeId: string
  label: string
  topicSlug: string
  topicTitle: string
  dueAt: string
  overdueDays: number
  intervalDays: number
  ease: number
  confidence: number
  status: string
  masteryState: MasteryState
  question: string
  rubric: string[]
  lastTestedAt: string | null
}

export interface ReviewQueue {
  items: ReviewItem[]
  count: number
}

export interface ReviewGradePayload {
  result: 'pass' | 'partial' | 'fail'
  feedback: string
  missedPoints: string[]
  evidenceNote: string
  nextReviewAt: string
  intervalDays: number
  ease: number
}

export type ReviewGradeResult =
  | { ok: true; review: ReviewGradePayload }
  | { ok: false; error: AiError }

export interface TopicRef {
  slug: string
  title: string
}

export interface KnowledgeNodeView {
  id: string
  label: string
  topicSlug: string
  topicTitle: string
  status: string
  masteryState: MasteryState
  confidence: number
  lastResult: string | null
  lastTestedAt: string | null
  nextReviewAt: string | null
  intervalDays: number
  ease: number
  evidenceCount: number
  prereqCount: number
  dependentCount: number
  due: boolean
}

export interface GraphEdge {
  from: string
  to: string
  kind: 'prereq' | 'related'
}

export interface KnowledgeSnapshot {
  nodes: KnowledgeNodeView[]
  edges: GraphEdge[]
  topics: TopicRef[]
}

export interface KnowledgeFilters {
  topicSlug?: string
  status?: string
  mastery?: MasteryState | 'all'
  search?: string
  dueOnly?: boolean
}

export interface KnowledgeEvidence {
  id: number
  kind: string
  result: string
  note: string | null
  createdAt: string
}

export interface KnowledgeEdgeView {
  id: string
  label: string
  kind: 'prereq' | 'related'
}

export interface KnowledgeDetail {
  node: KnowledgeNodeView
  evidence: KnowledgeEvidence[]
  masteryEvents: MasteryEvent[]
  prereqs: KnowledgeEdgeView[]
  related: KnowledgeEdgeView[]
  question: string
  rubric: string[]
}

export interface AddKnowledgeNodeInput {
  label: string
  topicSlug: string
  prereqId?: string | null
  relatedId?: string | null
}

export interface PlacementCandidateView {
  nodeId: string
  label: string
  prompt: string
  rubric: string[]
}

export interface PlacementResultItem {
  nodeId: string
  label: string
  result: 'pass' | 'partial' | 'fail'
}

export interface PlacementSummary {
  known: string[]
  unknown: string[]
  assessed: number
}

export interface PlacementView {
  sessionId: string
  topicSlug: string
  topicTitle: string
  question: PlacementCandidateView | null
  sources: SearchSource[]
  asked: number
  maxQuestions: number
  done: boolean
  results: PlacementResultItem[]
  summary: PlacementSummary | null
}

export interface PlacementGrade {
  result: 'pass' | 'partial' | 'fail'
  feedback: string
  missedPoints: string[]
  evidenceNote: string
}

export type PlacementStartResult =
  | { ok: true; view: PlacementView }
  | { ok: false; error: string }

export type PlacementAnswerResult =
  | { ok: true; grade: PlacementGrade; view: PlacementView }
  | { ok: false; error: AiError }

export type PlacementStopResult =
  | { ok: true; view: PlacementView }
  | { ok: false; error: string }

export interface Suggestion {
  topic: string
  topicSlug: string
  nodeIds: string[]
  nodeLabels: string[]
  reason: string
  estimatedMinutes: number
}

export type RecommendResult =
  | { ok: true; suggestions: Suggestion[]; source: 'model' | 'frontier' }
  | { ok: false; error: AiError }

export interface TopicProgress {
  slug: string
  title: string
  sessions: number
  attempts: number
  firstPasses: number
  passRate: number | null
  ratingCount: number
  averageRating: number | null
}

export interface RatingEntry {
  metricId: number
  topicSlug: string | null
  topicTitle: string
  rating: number
  note: string | null
  createdAt: string
}

export interface ProgressOverview {
  topics: TopicProgress[]
  totalSessions: number
  totalAttempts: number
  totalFirstPasses: number
  overallPassRate: number | null
  ratingCount: number
  averageRating: number | null
  recentRatings: RatingEntry[]
}

export interface QuickAdded {
  id: string
  label: string
}

export interface QuickAskMessage {
  role: 'user' | 'assistant'
  content: string
  sources?: SearchSource[]
}

export interface QuickAskInput {
  requestId: string
  messages: QuickAskMessage[]
  question: string
}

export interface QuickCaptureInput {
  question: string
  answer: string
}

export type QuickAskResult =
  | { ok: true; message: string; sources: SearchSource[] }
  | { ok: false; error: AiError }

export interface QuickDeltaEvent {
  requestId: string
  delta: string
}

export interface ProfileChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ProfileChatInput {
  requestId: string
  messages: ProfileChatMessage[]
  question: string
}

export type ProfileChatResult =
  | { ok: true; message: string }
  | { ok: false; error: AiError }

export interface ProfileDeltaEvent {
  requestId: string
  delta: string
}

export interface ProfileProposalCapability {
  label: string
  claim: 'pass' | 'partial' | 'fail'
  evidence: string
  prereqs: string[]
}

export interface ProfileProposalArea {
  title: string
  capabilities: ProfileProposalCapability[]
}

export interface ProfileProposal {
  summary: string
  background: string[]
  goals: string[]
  areas: ProfileProposalArea[]
}

export interface ProfileCaptureInput {
  messages: ProfileChatMessage[]
}

export type ProfileCaptureResult =
  | { ok: true; proposal: ProfileProposal }
  | { ok: false; error: AiError }

export interface ProfileSnapshot {
  name: string | null
  background: string[]
  goals: string[]
  capabilityCount: number
  claimedCount: number
}

export interface ProfileApplyInput {
  proposal: ProfileProposal
}

export interface ProfileVerificationQuestion {
  nodeId: string
  label: string
  prompt: string
  rubric: string[]
}

export type ProfilePrepareVerificationResult =
  | { ok: true; questions: ProfileVerificationQuestion[] }
  | { ok: false; error: string }

export type ProfileApplyResult =
  | {
      ok: true
      profile: ProfileSnapshot
      added: number
      merged: number
      verification: ProfileVerificationQuestion[]
      warning: string | null
    }
  | { ok: false; error: string }

export interface ProfileVerificationGradeInput {
  nodeId: string
  prompt: string
  rubric: string[]
  answer: string
}

export interface ProfileVerificationGrade {
  result: 'pass' | 'partial' | 'fail'
  feedback: string
  missedPoints: string[]
}

export type ProfileVerificationGradeResult =
  | { ok: true; grade: ProfileVerificationGrade }
  | { ok: false; error: AiError }

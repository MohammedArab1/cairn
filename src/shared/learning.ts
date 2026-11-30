export type ImpliedDepth = 'overview' | 'working' | 'deep'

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

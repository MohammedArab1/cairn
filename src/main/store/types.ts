import type { MasteryState, SearchSource, TopicBrief } from '../../shared/learning'

export type EvidenceKind = 'self-report' | 'placement' | 'lesson' | 'review'
export type EvidenceResult = 'pass' | 'partial' | 'fail'
export type NodeStatus = 'unknown' | 'learning' | 'known' | 'decayed'
export type EdgeKind = 'prereq' | 'related'

export interface KnowledgeNode {
  id: string
  label: string
  topicSlug: string
  domain: string | null
  aliases: string[]
  createdBy: 'ai' | 'user'
  createdAt: string
  archivedAt: string | null
  lastTestedAt: string | null
  nextReviewAt: string | null
  intervalDays: number
  ease: number
  lastResult: EvidenceResult | null
  masteryState: MasteryState
  masteryUpdatedAt: string | null
}

export interface NodeWithState extends KnowledgeNode {
  confidence: number
  status: NodeStatus
}

export interface Evidence {
  id: number
  nodeId: string
  kind: EvidenceKind
  result: EvidenceResult
  note: string | null
  sessionId: string | null
  createdAt: string
}

export interface NewEvidence {
  nodeId: string
  kind: EvidenceKind
  result: EvidenceResult
  note?: string | null
  sessionId?: string | null
  createdAt?: string
}

export interface Edge {
  fromId: string
  toId: string
  kind: EdgeKind
}

export interface NewNode {
  id: string
  label: string
  topicSlug: string
  domain?: string | null
  createdBy?: 'ai' | 'user'
  createdAt?: string
  prereqs?: string[]
  related?: string[]
}

export interface ProfileGoal {
  id: string
  text: string
  status: string
}

export interface ProfileBackground {
  id: string
  text: string
  source: string
}

export interface Profile {
  name: string | null
  preferences: Record<string, unknown>
  goals: ProfileGoal[]
  background: ProfileBackground[]
  updatedAt: string
}

export interface ProfilePatch {
  name?: string | null
  preferences?: Record<string, unknown>
  goals?: ProfileGoal[]
  background?: ProfileBackground[]
}

export interface Topic {
  slug: string
  title: string
  goal: string | null
  destination: string | null
  depth: string | null
  sessionMinutes: number | null
  status: string
  brief: TopicBrief | null
  goalId: string | null
  areaId: string | null
  sources: SearchSource[]
  createdAt: string
}

export interface NewTopic {
  slug: string
  title: string
  goal?: string | null
  destination?: string | null
  depth?: string | null
  sessionMinutes?: number | null
  status?: string
  brief?: TopicBrief | null
  goalId?: string | null
  areaId?: string | null
  sources?: SearchSource[]
  createdAt?: string
}

export interface PlanStep {
  id: string
  topicSlug: string
  position: number
  title: string
  capabilityId: string | null
  status: string
  test: {
    kind: string
    prompt: string
    rubric: string[]
  }
  updatedAt: string
}

export interface NewStep {
  id: string
  topicSlug: string
  position: number
  title: string
  capabilityId?: string | null
  status?: string
  testKind?: string | null
  testPrompt?: string | null
  rubric?: string[]
  updatedAt?: string
}

export interface Session {
  id: string
  topicSlug: string
  stepId: string | null
  opencodeSession: string
  startedAt: string
  endedAt: string | null
  messageCount: number
  summary: string | null
  tokensIn: number | null
  tokensOut: number | null
}

export interface NewSession {
  id: string
  topicSlug: string
  stepId?: string | null
  opencodeSession: string
  startedAt?: string
}

export interface Message {
  id: number
  sessionId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  sources: SearchSource[]
  createdAt: string
}

export interface Metric {
  id: number
  topicSlug: string | null
  stepId: string | null
  createdAt: string
  firstAttempt: EvidenceResult | null
  seconds: number | null
  rating: number | null
  ratingNote: string | null
  note: string | null
  tokensIn: number | null
  tokensOut: number | null
}

export interface NewMetric {
  topicSlug?: string | null
  stepId?: string | null
  createdAt?: string
  firstAttempt?: EvidenceResult | null
  seconds?: number | null
  rating?: number | null
  note?: string | null
  tokensIn?: number | null
  tokensOut?: number | null
}

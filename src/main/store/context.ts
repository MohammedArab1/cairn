import type { Db } from './sqlite'
import type { Goal, GoalArea } from '../../shared/learning'
import { getProfile } from './profile'
import { getGoal, getGoalArea } from './goals'
import { listNodes, listNodesByIds, nodeStates } from './nodes'
import { listRecentSummaries } from './sessions'
import { getTopic, listSteps } from './topics'
import type { NodeWithState, PlanStep, Profile, Topic } from './types'

export const CONTEXT_BUDGETS = {
  profile: 300,
  goal: 300,
  topic: 400,
  nodes: 700,
  summaries: 600
} as const

export interface ContextSection {
  name: string
  text: string
  estimatedTokens: number
}

export interface LearnerContext {
  text: string
  estimatedTokens: number
  sections: ContextSection[]
  profile: Profile
  goal: Goal | null
  area: GoalArea | null
  topic: Topic | null
  steps: PlanStep[]
  nodes: NodeWithState[]
}

export interface ContextOptions {
  topicSlug?: string
  nodeIds?: string[]
  now?: Date
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

function clip(text: string, maxTokens: number): string {
  if (!text) return ''
  if (estimateTokens(text) <= maxTokens) return text

  const limit = Math.max(0, maxTokens * 4)
  const slice = text.slice(0, limit)
  const lastLine = slice.lastIndexOf('\n')
  const body = lastLine > 0 ? slice.slice(0, lastLine) : slice

  return `${body}\n…`
}

function profileSection(profile: Profile): string {
  const lines: string[] = ['# Learner']

  if (profile.name) lines.push(`Name: ${profile.name}`)

  if (profile.goals.length > 0) {
    lines.push('Goals:')
    for (const goal of profile.goals) lines.push(`- ${goal.text} (${goal.status})`)
  }

  const preferenceEntries = Object.entries(profile.preferences)
  if (preferenceEntries.length > 0) {
    lines.push('Preferences:')
    for (const [key, value] of preferenceEntries) {
      lines.push(`- ${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`)
    }
  }

  if (profile.background.length > 0) {
    lines.push('Background:')
    for (const item of profile.background) lines.push(`- ${item.text}`)
  }

  return lines.length > 1 ? lines.join('\n') : ''
}

function goalSection(goal: Goal | null, area: GoalArea | null): string {
  if (!goal) return ''

  const lines = ['# Goal', `Title: ${goal.title}`, `Scope: ${goal.scope}`]
  if (goal.description) lines.push(`Description: ${goal.description}`)

  if (area) {
    lines.push('# Area')
    lines.push(`Title: ${area.title}`)
    if (area.why) lines.push(`Why: ${area.why}`)
    lines.push(`Current level: ${area.currentLevel}`)
    lines.push(`Target level: ${area.targetLevel}`)
    lines.push(`Priority: ${area.priority}`)
  }

  return lines.join('\n')
}

function topicSection(topic: Topic | null, steps: PlanStep[]): string {
  if (!topic) return ''

  const lines = ['# Topic', `Title: ${topic.title}`]
  if (topic.goal) lines.push(`Goal: ${topic.goal}`)
  if (topic.destination) lines.push(`Destination: ${topic.destination}`)
  if (topic.depth) lines.push(`Depth: ${topic.depth}`)

  if (steps.length > 0) {
    lines.push('Plan:')
    for (const step of steps) {
      const capability = step.capabilityId ? ` — ${step.capabilityId}` : ''
      lines.push(`${step.position + 1}. [${step.status}] ${step.title}${capability}`)
    }
  }

  return lines.join('\n')
}

function capabilitySection(nodes: NodeWithState[]): string {
  if (nodes.length === 0) return ''

  const groups: Array<[string, NodeWithState[]]> = [
    ['Proven', nodes.filter((node) => node.masteryState === 'proven')],
    ['Practiced', nodes.filter((node) => node.masteryState === 'practiced')],
    ['Seen', nodes.filter((node) => node.masteryState === 'seen')],
    ['Unknown', nodes.filter((node) => node.masteryState === 'unknown')]
  ]

  const lines = ['# Capabilities']
  for (const [label, group] of groups) {
    if (group.length === 0) continue
    lines.push(`${label}:`)
    for (const node of group) {
      lines.push(`- ${node.label} (${node.id} · ${node.masteryState})`)
    }
  }

  return lines.length > 1 ? lines.join('\n') : ''
}

function summarySection(summaries: string[]): string {
  if (summaries.length === 0) return ''
  return ['# Recent sessions', ...summaries.map((summary) => `- ${summary}`)].join('\n')
}

export function buildLearnerContext(db: Db, options: ContextOptions = {}): LearnerContext {
  const now = options.now ?? new Date()
  const profile = getProfile(db)
  const topic = options.topicSlug ? getTopic(db, options.topicSlug) : null
  const goal = topic?.goalId ? getGoal(db, topic.goalId) : null
  const area = topic?.areaId ? getGoalArea(db, topic.areaId) : null
  const steps = topic ? listSteps(db, topic.slug) : []

  const nodes = options.nodeIds
    ? listNodesByIds(db, options.nodeIds)
    : topic
      ? listNodes(db, { topicSlug: topic.slug })
      : []

  const states = [...nodeStates(db, nodes, now).values()].sort(
    (a, b) => b.confidence - a.confidence
  )
  const summaries = topic ? listRecentSummaries(db, topic.slug, 3) : []

  const sections: ContextSection[] = [
    { name: 'profile', text: clip(profileSection(profile), CONTEXT_BUDGETS.profile), estimatedTokens: 0 },
    { name: 'goal', text: clip(goalSection(goal, area), CONTEXT_BUDGETS.goal), estimatedTokens: 0 },
    { name: 'topic', text: clip(topicSection(topic, steps), CONTEXT_BUDGETS.topic), estimatedTokens: 0 },
    { name: 'capabilities', text: clip(capabilitySection(states), CONTEXT_BUDGETS.nodes), estimatedTokens: 0 },
    { name: 'sessions', text: clip(summarySection(summaries), CONTEXT_BUDGETS.summaries), estimatedTokens: 0 }
  ]

  for (const section of sections) {
    section.estimatedTokens = estimateTokens(section.text)
  }

  const text = sections
    .map((section) => section.text)
    .filter(Boolean)
    .join('\n\n')

  return {
    text,
    estimatedTokens: estimateTokens(text),
    sections,
    profile,
    goal,
    area,
    topic,
    steps,
    nodes: states
  }
}

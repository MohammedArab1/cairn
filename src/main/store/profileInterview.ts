import { randomUUID } from 'crypto'
import type {
  ProfileProposal,
  ProfileProposalCapability,
  ProfileSnapshot
} from '../../shared/learning'
import { slugify } from '../../shared/slug'
import { addEvidence, addNodes, getNode, listNodes } from './nodes'
import { getProfile, updateProfile } from './profile'
import type { Db } from './sqlite'
import { createTopic, getTopic } from './topics'
import type { ProfileBackground, ProfileGoal } from './types'

export interface AppliedProfileClaim {
  nodeId: string
  label: string
  claim: ProfileProposalCapability['claim']
  areaTitle: string
}

export interface ApplyProfileResult {
  profile: ProfileSnapshot
  added: number
  merged: number
  claims: AppliedProfileClaim[]
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function uniqueStrings(values: string[], existing: Set<string>, max: number): string[] {
  const next: string[] = []
  for (const value of values) {
    const text = value.trim()
    const key = normalizeText(text)
    if (!text || existing.has(key)) continue
    existing.add(key)
    next.push(text)
    if (next.length >= max) break
  }
  return next
}

export function profileSnapshot(db: Db): ProfileSnapshot {
  const profile = getProfile(db)
  const capabilityCount = db
    .prepare('SELECT COUNT(*) AS count FROM nodes WHERE archived_at IS NULL')
    .get() as { count: number }
  const claimedCount = unverifiedClaims(db).length

  return {
    name: profile.name,
    background: profile.background.map((item) => item.text),
    goals: profile.goals.map((item) => item.text),
    capabilityCount: Number(capabilityCount.count),
    claimedCount
  }
}

export function unverifiedClaims(db: Db): AppliedProfileClaim[] {
  const rows = db
    .prepare(
      `SELECT
         n.id,
         n.label,
         n.topic_slug,
         (
           SELECT e.result FROM evidence e
           WHERE e.node_id = n.id AND e.kind = 'self-report'
           ORDER BY e.created_at DESC, e.id DESC
           LIMIT 1
         ) AS result
       FROM nodes n
       WHERE n.archived_at IS NULL
         AND EXISTS (
           SELECT 1 FROM evidence e
           WHERE e.node_id = n.id AND e.kind = 'self-report'
             AND e.result IN ('pass', 'partial')
         )
         AND NOT EXISTS (
           SELECT 1 FROM evidence e
           WHERE e.node_id = n.id AND e.kind IN ('placement', 'lesson', 'review')
         )
       ORDER BY n.topic_slug, n.id`
    )
    .all() as Array<{ id: string; label: string; topic_slug: string; result: string | null }>

  return rows
    .filter(
      (row): row is { id: string; label: string; topic_slug: string; result: 'pass' | 'partial' } =>
        row.result === 'pass' || row.result === 'partial'
    )
    .map((row) => ({
      nodeId: row.id,
      label: row.label,
      claim: row.result,
      areaTitle: getTopic(db, row.topic_slug)?.title ?? row.topic_slug
    }))
}

export function applyProfileProposal(db: Db, proposal: ProfileProposal): ApplyProfileResult {
  const current = getProfile(db)
  const backgroundKeys = new Set(current.background.map((item) => normalizeText(item.text)))
  const goalKeys = new Set(current.goals.map((item) => normalizeText(item.text)))

  const newBackground: ProfileBackground[] = uniqueStrings(
    proposal.background,
    backgroundKeys,
    12
  ).map((text) => ({
    id: `bg-${randomUUID()}`,
    text,
    source: 'background-interview'
  }))

  const newGoals: ProfileGoal[] = uniqueStrings(proposal.goals, goalKeys, 8).map((text) => ({
    id: `goal-${randomUUID()}`,
    text,
    status: 'active'
  }))

  if (newBackground.length > 0 || newGoals.length > 0) {
    updateProfile(db, {
      background: [...current.background, ...newBackground],
      goals: [...current.goals, ...newGoals]
    })
  }

  let added = 0
  let merged = 0
  const claims: AppliedProfileClaim[] = []
  const claimedNodeIds = new Set<string>()

  for (const area of proposal.areas) {
    const topicSlug = slugify(area.title) || 'general'
    if (!getTopic(db, topicSlug)) {
      createTopic(db, {
        slug: topicSlug,
        title: area.title.trim(),
        status: 'background'
      })
    }
    const existingNodes = listNodes(db, { topicSlug })
    const byLabel = new Map(
      existingNodes.map((node) => [normalizeText(node.label), node.id])
    )
    const labelToId = new Map(byLabel)

    const rows = area.capabilities.map((capability) => {
      const key = normalizeText(capability.label)
      let id = byLabel.get(key)
      let isNew = false

      if (!id) {
        const base = `${topicSlug}.${slugify(capability.label) || 'capability'}`
        id = base
        let suffix = 2
        while (getNode(db, id)) {
          id = `${base}-${suffix}`
          suffix += 1
        }
        labelToId.set(key, id)
        isNew = true
      }

      return { capability, id, isNew }
    })

    const inputs = rows.map((row) => {
      const prereqs = row.capability.prereqs
        .map((label) => labelToId.get(normalizeText(label)))
        .filter((id): id is string => Boolean(id) && id !== row.id)

      return {
        id: row.id,
        label: row.capability.label.trim(),
        topicSlug,
        createdBy: 'ai' as const,
        prereqs
      }
    })

    addNodes(db, inputs)

    for (const row of rows) {
      const note = `Background interview: ${row.capability.evidence.trim()}`
      const duplicate = db
        .prepare(
          `SELECT 1 AS one FROM evidence
           WHERE node_id = ? AND kind = 'self-report' AND result = ? AND note = ?`
        )
        .get(row.id, row.capability.claim, note)

      if (!duplicate) {
        addEvidence(db, {
          nodeId: row.id,
          kind: 'self-report',
          result: row.capability.claim,
          note
        })
      }

      if (row.isNew) added += 1
      else merged += 1

      if (!claimedNodeIds.has(row.id)) {
        claimedNodeIds.add(row.id)
        claims.push({
          nodeId: row.id,
          label: row.capability.label.trim(),
          claim: row.capability.claim,
          areaTitle: area.title
        })
      }
    }
  }

  return {
    profile: profileSnapshot(db),
    added,
    merged,
    claims
  }
}

/**
 * Pick the strongest claims for the automatic check. Gaps are already useful
 * information and do not need a test; strong claims are the ones most likely
 * to distort the map if they are wrong.
 */
export function selectVerificationClaims(
  claims: AppliedProfileClaim[],
  limit = 5
): AppliedProfileClaim[] {
  const seen = new Set<string>()
  const candidates = claims.filter((claim) => {
    if (claim.claim === 'fail' || seen.has(claim.nodeId)) return false
    seen.add(claim.nodeId)
    return true
  })

  return [...candidates]
    .sort((a, b) => {
      const rank = (claim: AppliedProfileClaim): number => (claim.claim === 'pass' ? 0 : 1)
      return rank(a) - rank(b)
    })
    .slice(0, limit)
}

import { describe, expect, it } from 'vitest'
import type { ProfileProposal } from '../src/shared/learning'
import { addEvidence, getPrereqs, listEvidence, listNodes } from '../src/main/store/nodes'
import { listTopicSummaries } from '../src/main/store/lessons'
import {
  applyProfileProposal,
  profileSnapshot,
  selectVerificationClaims,
  unverifiedClaims
} from '../src/main/store/profileInterview'
import { getTopic } from '../src/main/store/topics'
import { testDb } from './helpers'

function proposal(): ProfileProposal {
  return {
    summary: 'A software engineer moving toward systems design.',
    background: ['Software engineer', 'Works with TypeScript'],
    goals: ['Get better at systems design'],
    areas: [
      {
        title: 'TypeScript',
        capabilities: [
          {
            label: 'Can explain how TypeScript narrows a union type',
            claim: 'pass',
            evidence: 'Uses TypeScript daily',
            prereqs: []
          },
          {
            label: 'Can configure strict compiler settings',
            claim: 'partial',
            evidence: 'Still copies most tsconfig settings',
            prereqs: ['Can explain how TypeScript narrows a union type']
          },
          {
            label: 'Can explain variance in generic types',
            claim: 'fail',
            evidence: 'Said generics still confuse them',
            prereqs: []
          }
        ]
      }
    ]
  }
}

describe('profile interview application', () => {
  it('merges profile facts, capabilities, evidence, and prerequisite edges', () => {
    const db = testDb()
    const result = applyProfileProposal(db, proposal())

    expect(result.added).toBe(3)
    expect(result.merged).toBe(0)
    expect(result.profile.background).toEqual([
      'Software engineer',
      'Works with TypeScript'
    ])
    expect(result.profile.goals).toEqual(['Get better at systems design'])
    expect(result.profile.capabilityCount).toBe(3)
    expect(result.profile.claimedCount).toBe(2)

    const nodes = listNodes(db, { topicSlug: 'typescript' })
    expect(nodes).toHaveLength(3)

    const topic = getTopic(db, 'typescript')
    expect(topic?.title).toBe('TypeScript')
    expect(topic?.status).toBe('background')
    expect(listTopicSummaries(db)).toHaveLength(0)

    const narrowing = nodes.find((node) =>
      node.label.includes('narrows a union type')
    )
    const strict = nodes.find((node) => node.label.includes('strict compiler'))
    const variance = nodes.find((node) => node.label.includes('variance'))
    expect(narrowing).toBeDefined()
    expect(strict).toBeDefined()
    expect(variance).toBeDefined()

    expect(getPrereqs(db, strict?.id ?? '')).toEqual([narrowing?.id])

    const evidence = listEvidence(db, variance?.id ?? '')
    expect(evidence).toHaveLength(1)
    expect(evidence[0]?.kind).toBe('self-report')
    expect(evidence[0]?.result).toBe('fail')
    expect(evidence[0]?.note).toContain('Background interview')
  })

  it('is idempotent for repeated proposals', () => {
    const db = testDb()
    applyProfileProposal(db, proposal())
    applyProfileProposal(db, proposal())

    expect(listNodes(db)).toHaveLength(3)
    expect(
      listEvidence(
        db,
        listNodes(db).find((node) => node.label.includes('variance'))?.id ?? ''
      )
    ).toHaveLength(1)

    const snapshot = profileSnapshot(db)
    expect(snapshot.background).toHaveLength(2)
    expect(snapshot.goals).toHaveLength(1)

    const claims = unverifiedClaims(db)
    expect(claims).toHaveLength(2)
    expect(claims.every((claim) => claim.areaTitle === 'TypeScript')).toBe(true)
  })

  it('stops counting a claim as unverified once real evidence exists', () => {
    const db = testDb()
    applyProfileProposal(db, proposal())

    const node = listNodes(db).find((item) => item.label.includes('narrows a union type'))
    expect(node).toBeDefined()

    addEvidence(db, {
      nodeId: node?.id ?? '',
      kind: 'placement',
      result: 'pass',
      note: 'Background verification'
    })

    expect(profileSnapshot(db).claimedCount).toBe(1)
    expect(unverifiedClaims(db).map((claim) => claim.nodeId)).not.toContain(node?.id)
  })

  it('selects at most five strong claims and skips gaps', () => {
    const claims = [
      ...Array.from({ length: 6 }, (_, index) => ({
        nodeId: `topic.cap-${index}`,
        label: `Can do thing ${index}`,
        claim: 'partial' as const,
        areaTitle: 'Topic'
      })),
      {
        nodeId: 'topic.gap',
        label: 'Can explain the gap',
        claim: 'fail' as const,
        areaTitle: 'Topic'
      }
    ]

    const selected = selectVerificationClaims(claims, 5)
    expect(selected).toHaveLength(5)
    expect(selected.every((claim) => claim.claim !== 'fail')).toBe(true)
    expect(new Set(selected.map((claim) => claim.nodeId)).size).toBe(5)
  })
})

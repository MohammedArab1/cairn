import { describe, expect, it } from 'vitest'
import { applyLadderResult, createLadder } from '../src/shared/placement'
import { addNodes, getNode, listEvidence } from '../src/main/store/nodes'
import { applyPlacementEvidence, placementCandidates } from '../src/main/store/placement'
import type { Db } from '../src/main/store/sqlite'
import { createSteps, createTopic, getStep } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const T = NOW.toISOString()

function setup(db: Db): void {
  createTopic(db, { slug: 'placement', title: 'Placement topic', createdAt: T })
  addNodes(db, [
    { id: 'placement.a', label: 'Can explain A', topicSlug: 'placement', createdAt: T },
    { id: 'placement.b', label: 'Can explain B', topicSlug: 'placement', createdAt: T },
    { id: 'placement.c', label: 'Can explain C', topicSlug: 'placement', createdAt: T }
  ])
  createSteps(db, [
    {
      id: 'placement-s1',
      topicSlug: 'placement',
      position: 0,
      title: 'A',
      capabilityId: 'placement.a',
      testPrompt: 'Explain A.',
      rubric: ['A core idea']
    },
    {
      id: 'placement-s2',
      topicSlug: 'placement',
      position: 1,
      title: 'B',
      capabilityId: 'placement.b',
      testPrompt: 'Explain B.',
      rubric: ['B core idea']
    },
    {
      id: 'placement-s3',
      topicSlug: 'placement',
      position: 2,
      title: 'C',
      capabilityId: 'placement.c',
      testPrompt: 'Explain C.',
      rubric: ['C core idea']
    }
  ])
}

describe('placement ladder', () => {
  it('starts at the middle', () => {
    const ladder = createLadder(5)
    expect(ladder.current).toBe(2)
    expect(ladder.done).toBe(false)
    expect(ladder.maxQuestions).toBe(8)
  })

  it('moves up on a pass and finishes above the top', () => {
    let ladder = createLadder(5)

    ladder = applyLadderResult(ladder, 'pass')
    expect(ladder.current).toBe(3)

    ladder = applyLadderResult(ladder, 'pass')
    expect(ladder.current).toBe(4)

    ladder = applyLadderResult(ladder, 'pass')
    expect(ladder.done).toBe(true)
    expect(ladder.current).toBeNull()
    expect(ladder.asked).toEqual([2, 3, 4])
    expect(ladder.results.map((entry) => entry.result)).toEqual(['pass', 'pass', 'pass'])
  })

  it('moves down on a fail and stops when the range collapses', () => {
    let ladder = createLadder(5)

    ladder = applyLadderResult(ladder, 'fail')
    expect(ladder.current).toBe(0)

    ladder = applyLadderResult(ladder, 'pass')
    expect(ladder.current).toBe(1)

    ladder = applyLadderResult(ladder, 'fail')
    expect(ladder.done).toBe(true)
    expect(ladder.asked).toEqual([2, 0, 1])
    expect(ladder.low).toBe(1)
    expect(ladder.high).toBe(0)
  })

  it('never asks more than the maximum', () => {
    let ladder = createLadder(50, 8)
    for (let index = 0; index < 8 && !ladder.done; index += 1) {
      ladder = applyLadderResult(ladder, 'pass')
    }
    expect(ladder.asked.length).toBeLessThanOrEqual(8)
    expect(ladder.done).toBe(true)
  })

  it('handles an empty candidate set', () => {
    expect(createLadder(0).done).toBe(true)
  })
})

describe('placement candidates and evidence', () => {
  it('orders candidates by step position and uses the step prompt', () => {
    const db = testDb()
    setup(db)
    addNodes(db, [
      {
        id: 'placement.d',
        label: 'Can explain D',
        topicSlug: 'placement',
        createdAt: T
      }
    ])

    const candidates = placementCandidates(db, 'placement')
    expect(candidates.map((candidate) => candidate.nodeId)).toEqual([
      'placement.a',
      'placement.b',
      'placement.c',
      'placement.d'
    ])
    expect(candidates[1]?.prompt).toBe('Explain B.')
    expect(candidates[3]?.prompt).toContain('Can explain D')
  })

  it('records placement evidence and marks the step passed', () => {
    const db = testDb()
    setup(db)

    applyPlacementEvidence(db, 'placement.b', 'pass', 'Placed above')

    expect(getStep(db, 'placement-s2')?.status).toBe('passed')
    const evidence = listEvidence(db, 'placement.b')
    expect(evidence).toHaveLength(1)
    expect(evidence[0]?.kind).toBe('placement')
    expect(getNode(db, 'placement.b')?.intervalDays).toBe(1)
  })

  it('treats a partial answer as learning and never downgrades a passed step', () => {
    const db = testDb()
    setup(db)

    applyPlacementEvidence(db, 'placement.c', 'partial', 'Partly placed')
    expect(getStep(db, 'placement-s3')?.status).toBe('learning')

    applyPlacementEvidence(db, 'placement.c', 'fail', 'Not placed')
    expect(getStep(db, 'placement-s3')?.status).toBe('learning')
  })

  it('returns no candidates for a missing topic', () => {
    const db = testDb()
    expect(placementCandidates(db, 'missing')).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import {
  addEdge,
  addEvidence,
  addNodes,
  frontier,
  getDependents,
  getNode,
  getPrereqs,
  listEdges,
  listEvidence,
  listNodes,
  nodeStates,
  prerequisiteClosure,
  rebuildNodeSchedules
} from '../src/main/store/nodes'
import { archiveNode } from '../src/main/store/nodes'
import { NOW, testDb } from './helpers'

const T = NOW.toISOString()
const DAY = 24 * 60 * 60 * 1000

describe('nodes and edges', () => {
  it('creates nodes and connects prerequisites', () => {
    const db = testDb()
    addNodes(db, [
      { id: 'a', label: 'A', topicSlug: 't', createdAt: T },
      { id: 'b', label: 'B', topicSlug: 't', createdAt: T },
      {
        id: 'c',
        label: 'C',
        topicSlug: 't',
        prereqs: ['a', 'b'],
        related: ['a'],
        createdAt: T
      }
    ])

    expect(getNode(db, 'c')?.label).toBe('C')
    expect(getPrereqs(db, 'c').sort()).toEqual(['a', 'b'])
    expect(getDependents(db, 'a')).toEqual(['c'])
    expect(prerequisiteClosure(db, 'c').map((node) => node.id).sort()).toEqual(['a', 'b'])
    expect(listEdges(db, 'related')).toHaveLength(1)
  })

  it('rolls back when a prerequisite is missing', () => {
    const db = testDb()
    expect(() =>
      addNodes(db, [
        { id: 'd', label: 'D', topicSlug: 't', prereqs: ['missing'], createdAt: T }
      ])
    ).toThrow(/Missing prerequisite/)
    expect(getNode(db, 'd')).toBeNull()
  })

  it('rejects an edge when either node is missing', () => {
    const db = testDb()
    addNodes(db, [{ id: 'a', label: 'A', topicSlug: 't', createdAt: T }])
    expect(() => addEdge(db, 'a', 'missing', 'prereq')).toThrow(/Both nodes must exist/)
  })

  it('hides archived nodes by default', () => {
    const db = testDb()
    addNodes(db, [{ id: 'a', label: 'A', topicSlug: 't', createdAt: T }])
    archiveNode(db, 'a')
    expect(listNodes(db)).toHaveLength(0)
    expect(listNodes(db, { includeArchived: true })).toHaveLength(1)
  })
})

describe('evidence and scheduling', () => {
  it('does not reschedule on self-report', () => {
    const db = testDb()
    addNodes(db, [{ id: 'n', label: 'N', topicSlug: 't', createdAt: T }])
    addEvidence(db, { nodeId: 'n', kind: 'self-report', result: 'pass', createdAt: T })

    const node = getNode(db, 'n')
    expect(node?.intervalDays).toBe(0)
    expect(node?.nextReviewAt).toBeNull()
    expect(node?.lastResult).toBeNull()
    expect(listEvidence(db, 'n')).toHaveLength(1)
  })

  it('schedules a lesson pass one day out', () => {
    const db = testDb()
    addNodes(db, [{ id: 'n', label: 'N', topicSlug: 't', createdAt: T }])
    addEvidence(db, { nodeId: 'n', kind: 'lesson', result: 'pass', createdAt: T })

    const node = getNode(db, 'n')
    expect(node?.intervalDays).toBe(1)
    expect(node?.lastResult).toBe('pass')
    expect(node?.nextReviewAt).toBe(new Date(NOW.getTime() + DAY).toISOString())
  })

  it('computes known and unknown states from evidence', () => {
    const db = testDb()
    addNodes(db, [
      { id: 'known', label: 'Known', topicSlug: 't', createdAt: T },
      { id: 'unknown', label: 'Unknown', topicSlug: 't', createdAt: T }
    ])

    for (let index = 0; index < 3; index += 1) {
      addEvidence(db, { nodeId: 'known', kind: 'lesson', result: 'pass', createdAt: T })
    }

    const states = nodeStates(db, undefined, NOW)
    expect(states.get('known')?.status).toBe('known')
    expect(states.get('unknown')?.status).toBe('unknown')
  })

  it('offers a node on the frontier only when its prerequisites are met', () => {
    const db = testDb()
    addNodes(db, [
      { id: 'p', label: 'Prereq', topicSlug: 't', createdAt: T },
      { id: 'c', label: 'Candidate', topicSlug: 't', prereqs: ['p'], createdAt: T }
    ])

    for (let index = 0; index < 3; index += 1) {
      addEvidence(db, { nodeId: 'p', kind: 'lesson', result: 'pass', createdAt: T })
    }

    const reachable = frontier(db, { now: NOW })
    expect(reachable.map((node) => node.id)).toContain('c')
    expect(reachable.map((node) => node.id)).not.toContain('p')
  })

  it('rebuilds scheduling fields from evidence', () => {
    const db = testDb()
    addNodes(db, [{ id: 'r', label: 'R', topicSlug: 't', createdAt: T }])
    addEvidence(db, { nodeId: 'r', kind: 'lesson', result: 'pass', createdAt: T })
    addEvidence(db, { nodeId: 'r', kind: 'lesson', result: 'pass', createdAt: T })

    db.prepare(
      "UPDATE nodes SET interval_days = 99, ease = 1.0, last_result = 'fail', next_review_at = NULL WHERE id = 'r'"
    ).run()

    expect(rebuildNodeSchedules(db)).toBe(1)

    const node = getNode(db, 'r')
    expect(node?.intervalDays).toBe(3)
    expect(node?.ease).toBeCloseTo(2.7, 6)
    expect(node?.lastResult).toBe('pass')
  })
})

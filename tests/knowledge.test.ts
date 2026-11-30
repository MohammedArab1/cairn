import { describe, expect, it } from 'vitest'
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
  updateKnowledgeLabel
} from '../src/main/store/knowledge'
import { addEdge, addEvidence, addNodes, getNode } from '../src/main/store/nodes'
import type { Db } from '../src/main/store/sqlite'
import { createSteps, createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const DAY = 24 * 60 * 60 * 1000
const T = NOW.toISOString()

function setup(db: Db): void {
  createTopic(db, { slug: 'knowledge', title: 'Knowledge topic', createdAt: T })
  addNodes(db, [
    {
      id: 'knowledge.a',
      label: 'Can explain A',
      topicSlug: 'knowledge',
      createdAt: T
    },
    {
      id: 'knowledge.b',
      label: 'Can explain B',
      topicSlug: 'knowledge',
      createdAt: T
    },
    {
      id: 'knowledge.c',
      label: 'Can explain C',
      topicSlug: 'knowledge',
      createdAt: T
    }
  ])
  addEdge(db, 'knowledge.b', 'knowledge.a', 'prereq')
  addEdge(db, 'knowledge.c', 'knowledge.b', 'prereq')

  createSteps(db, [
    {
      id: 'knowledge-s1',
      topicSlug: 'knowledge',
      position: 0,
      title: 'A step',
      capabilityId: 'knowledge.a',
      testKind: 'free-response',
      testPrompt: 'Explain A from memory.',
      rubric: ['Core idea', 'One example']
    }
  ])

  for (let index = 0; index < 3; index += 1) {
    addEvidence(db, {
      nodeId: 'knowledge.a',
      kind: 'lesson',
      result: 'pass',
      createdAt: T
    })
    addEvidence(db, {
      nodeId: 'knowledge.b',
      kind: 'lesson',
      result: 'pass',
      createdAt: T
    })
  }
}

describe('knowledge snapshot', () => {
  it('counts non-archived capabilities', () => {
    const db = testDb()
    setup(db)

    expect(countKnowledgeNodes(db)).toBe(3)
    archiveKnowledgeNode(db, 'knowledge.a')
    expect(countKnowledgeNodes(db)).toBe(2)
  })

  it('returns nodes, visible edges, topics, and computed state', () => {
    const db = testDb()
    setup(db)

    const snapshot = knowledgeSnapshot(db, {}, NOW)

    expect(snapshot.nodes).toHaveLength(3)
    expect(snapshot.edges).toHaveLength(2)
    expect(snapshot.topics).toEqual([{ slug: 'knowledge', title: 'Knowledge topic' }])

    const nodeA = snapshot.nodes.find((node) => node.id === 'knowledge.a')
    expect(nodeA).toMatchObject({
      status: 'known',
      evidenceCount: 3,
      prereqCount: 0,
      dependentCount: 1,
      due: false
    })

    const nodeC = snapshot.nodes.find((node) => node.id === 'knowledge.c')
    expect(nodeC).toMatchObject({
      status: 'unknown',
      evidenceCount: 0,
      prereqCount: 1,
      dependentCount: 0
    })
  })

  it('filters by status, search, topic, and due state', () => {
    const db = testDb()
    setup(db)

    expect(
      knowledgeSnapshot(db, { status: 'known' }, NOW)
        .nodes.map((node) => node.id)
        .sort()
    ).toEqual(['knowledge.a', 'knowledge.b'])

    expect(
      knowledgeSnapshot(db, { status: 'unknown' }, NOW).nodes.map((node) => node.id)
    ).toEqual(['knowledge.c'])

    expect(
      knowledgeSnapshot(db, { search: 'explain c' }, NOW).nodes.map((node) => node.id)
    ).toEqual(['knowledge.c'])

    expect(knowledgeSnapshot(db, { topicSlug: 'missing' }, NOW).nodes).toHaveLength(0)

    const due = knowledgeSnapshot(
      db,
      { status: 'due' },
      new Date(NOW.getTime() + 9 * DAY)
    )
    expect(due.nodes.map((node) => node.id).sort()).toEqual([
      'knowledge.a',
      'knowledge.b'
    ])
  })
})

describe('knowledge detail and manual corrections', () => {
  it('returns the step question, evidence, and edges', () => {
    const db = testDb()
    setup(db)

    const detail = knowledgeDetail(db, 'knowledge.a', NOW)
    expect(detail?.question).toBe('Explain A from memory.')
    expect(detail?.rubric).toEqual(['Core idea', 'One example'])
    expect(detail?.evidence).toHaveLength(3)

    const other = knowledgeDetail(db, 'knowledge.b', NOW)
    expect(other?.prereqs.map((edge) => edge.id)).toEqual(['knowledge.a'])
    expect(other?.question).toContain('Can explain B')

    expect(knowledgeDetail(db, 'missing')).toBeNull()
  })

  it('updates a label', () => {
    const db = testDb()
    setup(db)

    const updated = updateKnowledgeLabel(db, 'knowledge.b', 'Can explain B clearly')
    expect(updated.node.label).toBe('Can explain B clearly')
  })

  it('records a manual mark as self-report evidence', () => {
    const db = testDb()
    setup(db)

    const marked = markKnowledgeNode(db, 'knowledge.c', 'pass')
    expect(marked.node.evidenceCount).toBe(1)
    expect(marked.evidence[0]?.kind).toBe('self-report')
    expect(marked.evidence[0]?.result).toBe('pass')
  })

  it('adds a manual node with a prerequisite', () => {
    const db = testDb()
    setup(db)

    const created = addKnowledgeNode(db, {
      label: 'Can explain D',
      topicSlug: 'knowledge',
      prereqId: 'knowledge.b'
    })

    expect(created.node.id).toBe('knowledge.can-explain-d')
    expect(created.prereqs.map((edge) => edge.id)).toEqual(['knowledge.b'])
    expect(knowledgeSnapshot(db).nodes).toHaveLength(4)
  })
})

describe('knowledge edges', () => {
  it('adds and removes a related edge', () => {
    const db = testDb()
    setup(db)

    const added = addKnowledgeEdge(db, 'knowledge.a', 'knowledge.c', 'related')
    expect(added.related.map((edge) => edge.id)).toContain('knowledge.c')

    const removed = removeKnowledgeEdge(db, 'knowledge.a', 'knowledge.c', 'related')
    expect(removed.related.map((edge) => edge.id)).not.toContain('knowledge.c')
  })

  it('rejects self edges and prerequisite cycles', () => {
    const db = testDb()
    setup(db)

    expect(() => addKnowledgeEdge(db, 'knowledge.a', 'knowledge.a', 'prereq')).toThrow(
      /itself/
    )
    expect(() => addKnowledgeEdge(db, 'knowledge.a', 'knowledge.c', 'prereq')).toThrow(
      /cycle/
    )
  })

  it('archives a node and removes it from the snapshot', () => {
    const db = testDb()
    setup(db)

    archiveKnowledgeNode(db, 'knowledge.a')
    const snapshot = knowledgeSnapshot(db)

    expect(snapshot.nodes.map((node) => node.id).sort()).toEqual([
      'knowledge.b',
      'knowledge.c'
    ])
    expect(snapshot.edges).toHaveLength(1)
  })

  it('deletes a manual capability and its evidence', () => {
    const db = testDb()
    setup(db)

    const created = addKnowledgeNode(db, {
      label: 'Can explain D',
      topicSlug: 'knowledge'
    })
    markKnowledgeNode(db, created.node.id, 'pass')
    deleteKnowledgeNode(db, created.node.id)

    expect(getNode(db, created.node.id)).toBeNull()
    const evidence = db
      .prepare('SELECT COUNT(*) AS count FROM evidence WHERE node_id = ?')
      .get(created.node.id) as { count: number }
    expect(Number(evidence.count)).toBe(0)
  })

  it('refuses to delete a capability used by a plan step', () => {
    const db = testDb()
    setup(db)

    expect(() => deleteKnowledgeNode(db, 'knowledge.a')).toThrow(/plan step/)
  })
})

import { describe, expect, it } from 'vitest'
import { addEvidence, addNodes, frontier } from '../src/main/store/nodes'
import {
  fallbackSuggestions,
  sanitizeSuggestions
} from '../src/main/store/recommend'
import type { Db } from '../src/main/store/sqlite'
import { createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const T = NOW.toISOString()

function setup(db: Db): void {
  createTopic(db, { slug: 'topic-a', title: 'Topic A', createdAt: T })
  createTopic(db, { slug: 'topic-b', title: 'Topic B', createdAt: T })
  addNodes(db, [
    { id: 'a1', label: 'Can explain A1', topicSlug: 'topic-a', createdAt: T },
    {
      id: 'a2',
      label: 'Can explain A2',
      topicSlug: 'topic-a',
      prereqs: ['a1'],
      createdAt: T
    },
    { id: 'b1', label: 'Can explain B1', topicSlug: 'topic-b', createdAt: T },
    {
      id: 'b2',
      label: 'Can explain B2',
      topicSlug: 'topic-b',
      prereqs: ['b1'],
      createdAt: T
    }
  ])

  for (let index = 0; index < 3; index += 1) {
    addEvidence(db, { nodeId: 'a1', kind: 'lesson', result: 'pass', createdAt: T })
    addEvidence(db, { nodeId: 'b1', kind: 'lesson', result: 'pass', createdAt: T })
  }
}

describe('frontier suggestions', () => {
  it('builds one suggestion per topic from the frontier', () => {
    const db = testDb()
    setup(db)

    const suggestions = fallbackSuggestions(db)
    expect(suggestions.map((suggestion) => suggestion.topicSlug).sort()).toEqual([
      'topic-a',
      'topic-b'
    ])

    const a = suggestions.find((suggestion) => suggestion.topicSlug === 'topic-a')
    expect(a?.nodeIds).toEqual(['a2'])
    expect(a?.nodeLabels).toEqual(['Can explain A2'])
    expect(a?.reason).toContain('Can explain A1')
    expect(a?.estimatedMinutes).toBe(30)
  })

  it('sanitizes model output, drops fake nodes and duplicate topics', () => {
    const db = testDb()
    setup(db)
    const nodes = frontier(db)

    const suggestions = sanitizeSuggestions(
      db,
      [
        {
          topic: 'Topic A',
          nodeIds: ['a2', 'missing.node'],
          reason: 'You know A1; A2 is the next gap.',
          estimatedMinutes: 30
        },
        {
          topic: 'Topic B',
          nodeIds: ['b2'],
          reason: 'You know B1; B2 is the next gap.',
          estimatedMinutes: 25
        },
        {
          topic: 'Topic A again',
          nodeIds: ['a2'],
          reason: 'Duplicate topic',
          estimatedMinutes: 20
        }
      ],
      nodes
    )

    expect(suggestions).toHaveLength(2)
    expect(suggestions[0]?.nodeIds).toEqual(['a2'])
    expect(suggestions[0]?.nodeLabels).toEqual(['Can explain A2'])
    expect(suggestions[1]?.nodeIds).toEqual(['b2'])
    expect(suggestions.some((suggestion) => suggestion.nodeIds.includes('missing.node'))).toBe(
      false
    )
  })

  it('fills missing slots from the deterministic frontier', () => {
    const db = testDb()
    setup(db)

    const suggestions = sanitizeSuggestions(
      db,
      [
        {
          topic: 'Topic A',
          nodeIds: ['a2'],
          reason: 'The next A step.',
          estimatedMinutes: 30
        }
      ],
      frontier(db)
    )

    expect(suggestions).toHaveLength(2)
    expect(suggestions.map((suggestion) => suggestion.topicSlug)).toEqual([
      'topic-a',
      'topic-b'
    ])
  })

  it('repairs an empty reason and clamps the time estimate', () => {
    const db = testDb()
    setup(db)

    const suggestions = sanitizeSuggestions(
      db,
      [
        {
          topic: 'Topic A',
          nodeIds: ['a2'],
          reason: '   ',
          estimatedMinutes: 5
        }
      ],
      frontier(db)
    )

    expect(suggestions[0]?.reason).toContain('Can explain A1')
    expect(suggestions[0]?.estimatedMinutes).toBe(10)
  })

  it('returns nothing when the frontier is empty', () => {
    const db = testDb()
    const suggestions = fallbackSuggestions(db)
    expect(suggestions).toEqual([])
  })
})

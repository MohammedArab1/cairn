import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/types'
import { addNodes } from '../src/main/store/nodes'
import { openLessonSession } from '../src/main/store/lessons'
import { createSteps, createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const { searchForAction, searchActions } = vi.hoisted(() => {
  const searchActions: string[] = []
  return {
    searchActions,
    searchForAction: vi.fn(async (_db: unknown, _settings: unknown, action: string) => {
      searchActions.push(action)
      return {
        query: 'test',
        sources: [],
        errors: [],
        fetchedAt: new Date().toISOString()
      }
    })
  }
})

vi.mock('../src/main/search', () => ({
  searchForAction,
  sourcesBlockFor: () => '',
  sourcesBlock: () => '',
  responseSources: () => []
}))

import { gradeLesson } from '../src/main/ai/lessons'

const T = NOW.toISOString()

function setup(db: ReturnType<typeof testDb>): string {
  createTopic(db, { slug: 'search-topic', title: 'Search topic', createdAt: T })
  addNodes(db, [
    {
      id: 'search-topic.a',
      label: 'Can name a force',
      topicSlug: 'search-topic',
      createdAt: T
    }
  ])
  createSteps(db, [
    {
      id: 'search-topic-s1',
      topicSlug: 'search-topic',
      position: 0,
      title: 'Name the forces',
      capabilityId: 'search-topic.a',
      testPrompt: 'Name the forces.',
      rubric: ['Names a force']
    }
  ])

  return openLessonSession(db, 'search-topic', 'search-topic-s1').sessionId
}

describe('search boundaries', () => {
  it('does not call search for a grading action', async () => {
    const db = testDb()
    const sessionId = setup(db)
    searchForAction.mockClear()
    searchActions.length = 0

    const result = await gradeLesson(
      db,
      { ...DEFAULT_SETTINGS, provider: 'mock' },
      sessionId,
      'short'
    )

    expect(result.grade.result).toBe('partial')
    expect(searchForAction).not.toHaveBeenCalled()
    expect(searchActions).toEqual([])
  })

  it('searches only for the writeback proposal after a pass', async () => {
    const db = testDb()
    const sessionId = setup(db)
    searchForAction.mockClear()
    searchActions.length = 0

    const result = await gradeLesson(
      db,
      { ...DEFAULT_SETTINGS, provider: 'mock' },
      sessionId,
      'A force is a push or a pull that can change an object’s motion or shape.'
    )

    expect(result.grade.result).toBe('pass')
    expect(result.writeback).not.toBeNull()
    expect(searchActions).toEqual(['writeback'])
  })
})

import { describe, expect, it } from 'vitest'
import {
  appendMessage,
  createSession,
  endSession,
  getSession,
  listAllMessages,
  listMessages,
  listRecentSummaries,
  listSessions
} from '../src/main/store/sessions'
import { createTopic } from '../src/main/store/topics'
import { NOW, testDb } from './helpers'

const T = NOW.toISOString()

function seedTopic(db: ReturnType<typeof testDb>): void {
  createTopic(db, { slug: 'sess', title: 'Session topic', createdAt: T })
}

describe('sessions and messages', () => {
  it('creates a session and counts messages', () => {
    const db = testDb()
    seedTopic(db)

    createSession(db, {
      id: 'sess1',
      topicSlug: 'sess',
      stepId: null,
      opencodeSession: 'opencode-abc',
      startedAt: T
    })

    appendMessage(db, { sessionId: 'sess1', role: 'user', content: 'Hello', createdAt: T })
    appendMessage(db, { sessionId: 'sess1', role: 'assistant', content: 'Hi', createdAt: T })

    const session = getSession(db, 'sess1')
    expect(session?.messageCount).toBe(2)
    expect(session?.opencodeSession).toBe('opencode-abc')

    const messages = listMessages(db, 'sess1')
    expect(messages.map((message) => message.content)).toEqual(['Hello', 'Hi'])
    expect(listAllMessages(db)).toHaveLength(2)
  })

  it('ends a session with a summary and exposes it', () => {
    const db = testDb()
    seedTopic(db)
    createSession(db, {
      id: 'sess1',
      topicSlug: 'sess',
      opencodeSession: 'opencode-abc',
      startedAt: T
    })

    endSession(db, 'sess1', { summary: 'Covered loops, still weak on functions.' })

    expect(getSession(db, 'sess1')?.summary).toContain('Covered loops')
    expect(listRecentSummaries(db, 'sess')).toEqual([
      'Covered loops, still weak on functions.'
    ])
    expect(listSessions(db, 'sess')).toHaveLength(1)
  })

  it('rejects a session for a missing topic', () => {
    const db = testDb()
    expect(() =>
      createSession(db, {
        id: 'bad',
        topicSlug: 'missing',
        opencodeSession: 'opencode-bad'
      })
    ).toThrow()
  })
})

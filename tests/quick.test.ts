import { describe, expect, it } from 'vitest'
import { getNode, listEvidence, listNodes } from '../src/main/store/nodes'
import { listMasteryEvents } from '../src/main/store/mastery'
import { captureQuickAsk } from '../src/main/store/quick'
import { testDb } from './helpers'

describe('quick ask capture', () => {
  it('adds explored capabilities as seen, without claiming mastery', () => {
    const db = testDb()

    const added = captureQuickAsk(
      db,
      'Monads',
      [
        { label: 'Can explain what a monad is' },
        { label: 'Can explain what a monad is' },
        { label: 'Can use a monad in code' }
      ],
      'What is a monad?'
    )

    expect(added).toHaveLength(2)

    const nodes = listNodes(db)
    expect(nodes).toHaveLength(2)
    expect(nodes.every((node) => node.topicSlug === 'monads')).toBe(true)
    expect(nodes.every((node) => node.masteryState === 'seen')).toBe(true)

    const events = listMasteryEvents(db, added[0]?.id ?? '')
    expect(events).toHaveLength(1)
    expect(events[0]?.state).toBe('seen')
    expect(events[0]?.source).toBe('quick-ask')
    expect(events[0]?.note).toContain('Quick ask')
    expect(listEvidence(db, added[0]?.id ?? '')).toHaveLength(0)
  })

  it('reuses a matching capability instead of duplicating it', () => {
    const db = testDb()

    captureQuickAsk(
      db,
      'Monads',
      [{ label: 'Can explain what a monad is' }],
      'First question'
    )
    const added = captureQuickAsk(
      db,
      'Monads',
      [{ label: 'Can explain what a monad is' }],
      'Second question'
    )

    expect(added).toHaveLength(1)
    expect(listNodes(db)).toHaveLength(1)
    expect(getNode(db, added[0]?.id ?? '')?.masteryState).toBe('seen')
    expect(listMasteryEvents(db, added[0]?.id ?? '')).toHaveLength(2)
  })

  it('falls back to a general topic when the title is empty', () => {
    const db = testDb()

    const added = captureQuickAsk(
      db,
      '',
      [{ label: 'Can explain something' }],
      'A question'
    )

    expect(added[0]?.id.startsWith('quick-ask.')).toBe(true)
  })
})

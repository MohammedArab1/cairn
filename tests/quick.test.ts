import { describe, expect, it } from 'vitest'
import { listEvidence, listNodes } from '../src/main/store/nodes'
import { captureQuickAsk } from '../src/main/store/quick'
import { testDb } from './helpers'

describe('quick ask capture', () => {
  it('adds explored capabilities with self-report partial evidence', () => {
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

    const evidence = listEvidence(db, added[0]?.id ?? '')
    expect(evidence).toHaveLength(1)
    expect(evidence[0]?.kind).toBe('self-report')
    expect(evidence[0]?.result).toBe('partial')
    expect(evidence[0]?.note).toContain('Quick ask')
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
    expect(listEvidence(db, added[0]?.id ?? '')).toHaveLength(2)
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

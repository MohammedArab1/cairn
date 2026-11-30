import { describe, expect, it } from 'vitest'
import { addEvidence, listNodes, nodeStates } from '../src/main/store/nodes'
import { NOW, testDb } from './helpers'

const T = NOW.toISOString()

describe('storage benchmark', () => {
  it(
    'handles 10,000 nodes within the Phase 1 budget',
    () => {
      const db = testDb()
      db.exec('BEGIN IMMEDIATE')

      const insertNode = db.prepare(
        `INSERT INTO nodes (id, label, topic_slug, domain, aliases, created_by, created_at,
          archived_at, last_tested_at, next_review_at, interval_days, ease, last_result)
         VALUES (?, ?, 'bench', NULL, '[]', 'ai', ?, NULL, NULL, NULL, 0, 2.5, NULL)`
      )
      const insertEdge = db.prepare(
        "INSERT INTO edges (from_id, to_id, kind) VALUES (?, ?, 'prereq')"
      )
      const insertEvidence = db.prepare(
        `INSERT INTO evidence (node_id, kind, result, note, session_id, created_at)
         VALUES (?, 'lesson', 'pass', NULL, NULL, ?)`
      )

      for (let index = 0; index < 10_000; index += 1) {
        insertNode.run(`bench.n${index}`, `Capability number ${index}`, T)
        if (index > 0) insertEdge.run(`bench.n${index}`, `bench.n${index - 1}`)
        if (index % 2 === 0) insertEvidence.run(`bench.n${index}`, T)
      }

      db.exec('COMMIT')

      const loadStart = performance.now()
      const nodes = listNodes(db)
      const loadMs = performance.now() - loadStart

      const stateStart = performance.now()
      const states = nodeStates(db, nodes, NOW)
      const stateMs = performance.now() - stateStart

      const saveStart = performance.now()
      addEvidence(db, { nodeId: 'bench.n0', kind: 'review', result: 'pass', createdAt: T })
      const saveMs = performance.now() - saveStart

      console.log(
        JSON.stringify({
          nodes: nodes.length,
          states: states.size,
          loadMs: Math.round(loadMs),
          stateMs: Math.round(stateMs),
          saveMs: Math.round(saveMs)
        })
      )

      expect(nodes).toHaveLength(10_000)
      expect(states.size).toBe(10_000)
      expect(loadMs).toBeLessThan(300)
      expect(stateMs).toBeLessThan(300)
      expect(saveMs).toBeLessThan(100)
    },
    30_000
  )
})

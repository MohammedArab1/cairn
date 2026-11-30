import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { exportSnapshot } from '../src/main/store/export'
import { recordMetric, firstAttemptPassRate, listMetrics } from '../src/main/store/metrics'
import { appendMessage, createSession } from '../src/main/store/sessions'
import { NOW, seedDemo, tempDir, testDb } from './helpers'

const T = NOW.toISOString()

describe('metrics', () => {
  it('computes the first-attempt pass rate', () => {
    const db = testDb()

    recordMetric(db, { topicSlug: 'a', firstAttempt: 'pass', createdAt: T })
    recordMetric(db, { topicSlug: 'a', firstAttempt: 'fail', createdAt: T })
    recordMetric(db, { topicSlug: 'a', firstAttempt: 'partial', createdAt: T })
    recordMetric(db, { topicSlug: 'b', firstAttempt: 'pass', createdAt: T })

    expect(firstAttemptPassRate(db, 'a')).toBeCloseTo(1 / 3, 6)
    expect(firstAttemptPassRate(db, 'b')).toBe(1)
    expect(firstAttemptPassRate(db, 'missing')).toBeNull()
    expect(listMetrics(db, 'a')).toHaveLength(3)
  })
})

describe('export', () => {
  it('writes readable JSON, JSONL, and CSV with a manifest', () => {
    const db = testDb()
    seedDemo(db)

    createSession(db, {
      id: 'export-session',
      topicSlug: 'python',
      opencodeSession: 'opencode-export',
      startedAt: T
    })
    appendMessage(db, {
      sessionId: 'export-session',
      role: 'user',
      content: 'Explain loops',
      createdAt: T
    })
    recordMetric(db, {
      topicSlug: 'python',
      firstAttempt: 'pass',
      createdAt: T,
      note: 'clear, with a comma'
    })

    const target = tempDir('cairn-export-')
    const result = exportSnapshot(db, target, NOW)

    expect(result.counts.nodes).toBe(3)
    expect(result.counts.topics).toBe(1)
    expect(result.counts.steps).toBe(3)
    expect(result.counts.evidence).toBe(2)
    expect(result.counts.sessions).toBe(1)
    expect(result.counts.messages).toBe(1)
    expect(result.counts.metrics).toBe(1)

    const manifest = JSON.parse(readFileSync(join(target, 'manifest.json'), 'utf8')) as {
      schemaVersion: number
      exportedAt: string
      counts: { nodes: number }
    }
    expect(manifest.schemaVersion).toBe(1)
    expect(manifest.exportedAt).toBe(NOW.toISOString())
    expect(manifest.counts.nodes).toBe(3)

    const nodes = JSON.parse(readFileSync(join(target, 'nodes.json'), 'utf8')) as unknown[]
    expect(nodes).toHaveLength(3)

    const evidenceLines = readFileSync(join(target, 'evidence.jsonl'), 'utf8')
      .trim()
      .split('\n')
    expect(evidenceLines).toHaveLength(2)

    const csv = readFileSync(join(target, 'metrics.csv'), 'utf8')
    expect(csv.startsWith('id,topicSlug,stepId,createdAt,firstAttempt')).toBe(true)
    expect(csv).toContain('"clear, with a comma"')
  })
})

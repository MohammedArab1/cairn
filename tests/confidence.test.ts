import { describe, expect, it } from 'vitest'
import { confidenceFrom, evidenceValue, statusFrom } from '../src/main/store/confidence'
import type { Evidence, EvidenceKind, EvidenceResult } from '../src/main/store/types'

const NOW = Date.parse('2026-11-30T12:00:00.000Z')

function evidence(
  kind: EvidenceKind,
  result: EvidenceResult,
  createdAt = new Date(NOW).toISOString()
): Evidence {
  return {
    id: 1,
    nodeId: 'test.node',
    kind,
    result,
    note: null,
    sessionId: null,
    createdAt
  }
}

describe('confidence', () => {
  it('scores one lesson pass at about 0.55', () => {
    expect(confidenceFrom([evidence('lesson', 'pass')], NOW)).toBeCloseTo(0.5507, 3)
  })

  it('scores two lesson passes at about 0.80', () => {
    expect(
      confidenceFrom([evidence('lesson', 'pass'), evidence('lesson', 'pass')], NOW)
    ).toBeCloseTo(0.7981, 3)
  })

  it('scores self-report much lower than a lesson pass', () => {
    expect(confidenceFrom([evidence('self-report', 'pass')], NOW)).toBeCloseTo(0.1813, 3)
  })

  it('counts partial as 0.4 of the weight', () => {
    const partial = evidenceValue(evidence('lesson', 'partial'), NOW)
    const pass = evidenceValue(evidence('lesson', 'pass'), NOW)
    expect(partial).toBeCloseTo(pass * 0.4, 6)
  })

  it('counts a fail as zero evidence value', () => {
    expect(evidenceValue(evidence('lesson', 'fail'), NOW)).toBe(0)
  })

  it('decays evidence over time', () => {
    const fresh = evidenceValue(evidence('review', 'pass'), NOW)
    const old = evidenceValue(
      evidence('review', 'pass', new Date(NOW - 45 * 24 * 60 * 60 * 1000).toISOString()),
      NOW
    )
    expect(old).toBeCloseTo(fresh / Math.E, 6)
  })

  it('caps confidence below certainty', () => {
    const many = Array.from({ length: 20 }, () => evidence('review', 'pass'))
    expect(confidenceFrom(many, NOW)).toBeLessThanOrEqual(0.98)
  })
})

describe('status', () => {
  const node = { nextReviewAt: null, intervalDays: 0 }

  it('is unknown below 0.25', () => {
    expect(statusFrom(0.2, node, NOW)).toBe('unknown')
  })

  it('is learning between 0.25 and 0.70', () => {
    expect(statusFrom(0.5, node, NOW)).toBe('learning')
  })

  it('is known at 0.70 or above', () => {
    expect(statusFrom(0.75, node, NOW)).toBe('known')
  })

  it('is decayed when more than one interval overdue', () => {
    const overdue = {
      nextReviewAt: new Date(NOW - 5 * 24 * 60 * 60 * 1000).toISOString(),
      intervalDays: 3
    }
    expect(statusFrom(0.8, overdue, NOW)).toBe('decayed')
  })

  it('is not decayed just after the due date', () => {
    const recent = {
      nextReviewAt: new Date(NOW - 2 * 24 * 60 * 60 * 1000).toISOString(),
      intervalDays: 3
    }
    expect(statusFrom(0.8, recent, NOW)).toBe('known')
  })
})

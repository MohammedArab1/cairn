import { describe, expect, it } from 'vitest'
import { INITIAL_SCHEDULE, nextSchedule } from '../src/main/store/scheduler'

const NOW = new Date('2026-11-30T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

describe('scheduler', () => {
  it('gives the first pass a one-day interval', () => {
    const schedule = nextSchedule(INITIAL_SCHEDULE, 'pass', NOW)
    expect(schedule.intervalDays).toBe(1)
    expect(schedule.ease).toBeCloseTo(2.6, 6)
    expect(schedule.nextReviewAt).toBe(new Date(NOW.getTime() + DAY).toISOString())
  })

  it('multiplies the interval by ease after a second pass', () => {
    const schedule = nextSchedule({ intervalDays: 1, ease: 2.6 }, 'pass', NOW)
    expect(schedule.intervalDays).toBe(3)
    expect(schedule.ease).toBeCloseTo(2.7, 6)
  })

  it('halves the interval after a partial answer', () => {
    const schedule = nextSchedule({ intervalDays: 10, ease: 2.5 }, 'partial', NOW)
    expect(schedule.intervalDays).toBe(5)
    expect(schedule.ease).toBeCloseTo(2.45, 6)
  })

  it('resets after a fail', () => {
    const schedule = nextSchedule({ intervalDays: 40, ease: 2.5 }, 'fail', NOW)
    expect(schedule.intervalDays).toBe(1)
    expect(schedule.ease).toBeCloseTo(2.3, 6)
  })

  it('never lets ease fall below 1.3', () => {
    const schedule = nextSchedule({ intervalDays: 10, ease: 1.3 }, 'fail', NOW)
    expect(schedule.ease).toBeCloseTo(1.3, 6)
  })

  it('never lets ease rise above 3.0', () => {
    const schedule = nextSchedule({ intervalDays: 10, ease: 3.0 }, 'pass', NOW)
    expect(schedule.ease).toBe(3.0)
  })

  it('caps the interval at 180 days', () => {
    const schedule = nextSchedule({ intervalDays: 170, ease: 3.0 }, 'pass', NOW)
    expect(schedule.intervalDays).toBe(180)
  })
})

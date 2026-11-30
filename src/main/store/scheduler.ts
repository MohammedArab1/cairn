import type { EvidenceResult } from './types'

export interface ScheduleState {
  intervalDays: number
  ease: number
  nextReviewAt: string | null
}

export const INITIAL_SCHEDULE: ScheduleState = {
  intervalDays: 0,
  ease: 2.5,
  nextReviewAt: null
}

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_INTERVAL_DAYS = 180
const MIN_EASE = 1.3
const MAX_EASE = 3.0

export function nextSchedule(
  current: Pick<ScheduleState, 'intervalDays' | 'ease'>,
  result: EvidenceResult,
  now = new Date()
): ScheduleState {
  let interval = current.intervalDays
  let ease = current.ease

  if (result === 'pass') {
    interval = interval === 0 ? 1 : Math.round(interval * ease)
    ease = Math.min(MAX_EASE, ease + 0.1)
  } else if (result === 'partial') {
    interval = Math.max(1, Math.round(interval * 0.5))
    ease = Math.max(MIN_EASE, ease - 0.05)
  } else {
    interval = 1
    ease = Math.max(MIN_EASE, ease - 0.2)
  }

  interval = Math.min(MAX_INTERVAL_DAYS, interval)

  return {
    intervalDays: interval,
    ease,
    nextReviewAt: new Date(now.getTime() + interval * DAY_MS).toISOString()
  }
}

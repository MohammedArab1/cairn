export type PlacementResult = 'pass' | 'partial' | 'fail'

export interface LadderState {
  count: number
  low: number
  high: number
  asked: number[]
  results: Array<{ index: number; result: PlacementResult }>
  maxQuestions: number
  done: boolean
}

export function createLadder(count: number, maxQuestions = 8): LadderState {
  return {
    count,
    low: 0,
    high: count - 1,
    asked: [],
    results: [],
    maxQuestions,
    done: count === 0
  }
}

export function finishLadder(state: LadderState): LadderState {
  return { ...state, done: true }
}

export function fallbackIndex(state: LadderState): number | null {
  if (state.done || state.low > state.high) return null

  const mid = Math.floor((state.low + state.high) / 2)

  for (let offset = 0; offset <= state.high - state.low; offset += 1) {
    for (const index of [mid + offset, mid - offset]) {
      if (index >= state.low && index <= state.high && !state.asked.includes(index)) {
        return index
      }
    }
  }

  return null
}

export function applyLadderResultAt(
  state: LadderState,
  index: number,
  result: PlacementResult
): LadderState {
  if (
    state.done ||
    index < 0 ||
    index >= state.count ||
    state.asked.includes(index)
  ) {
    return state
  }

  const next: LadderState = {
    ...state,
    asked: [...state.asked, index],
    results: [...state.results, { index, result }],
    low: result === 'pass' ? index + 1 : state.low,
    high: result === 'pass' ? state.high : index - 1
  }

  if (next.asked.length >= next.maxQuestions || next.low > next.high) {
    return { ...next, done: true }
  }

  return next
}

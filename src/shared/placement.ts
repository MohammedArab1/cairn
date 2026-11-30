export type PlacementResult = 'pass' | 'partial' | 'fail'

export interface LadderState {
  count: number
  low: number
  high: number
  current: number | null
  asked: number[]
  results: Array<{ index: number; result: PlacementResult }>
  maxQuestions: number
  done: boolean
}

function advance(state: LadderState): LadderState {
  if (
    state.done ||
    state.low > state.high ||
    state.asked.length >= state.maxQuestions
  ) {
    return { ...state, current: null, done: true }
  }

  const mid = Math.floor((state.low + state.high) / 2)

  for (let offset = 0; offset <= state.high - state.low; offset += 1) {
    for (const index of [mid + offset, mid - offset]) {
      if (index >= state.low && index <= state.high && !state.asked.includes(index)) {
        return { ...state, current: index }
      }
    }
  }

  return { ...state, current: null, done: true }
}

export function createLadder(count: number, maxQuestions = 8): LadderState {
  const initial: LadderState = {
    count,
    low: 0,
    high: count - 1,
    current: null,
    asked: [],
    results: [],
    maxQuestions,
    done: count === 0
  }

  return initial.done ? initial : advance(initial)
}

export function applyLadderResult(state: LadderState, result: PlacementResult): LadderState {
  if (state.done || state.current === null) return state

  const index = state.current
  const next: LadderState = {
    ...state,
    asked: [...state.asked, index],
    results: [...state.results, { index, result }],
    low: result === 'pass' ? index + 1 : state.low,
    high: result === 'pass' ? state.high : index - 1,
    current: null
  }

  return advance(next)
}

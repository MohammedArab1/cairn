import { create } from 'zustand'
import type {
  IntakeResult,
  PlanResult,
  SavedTopic,
  TopicBrief
} from '../../shared/learning'

export type Route =
  | 'home'
  | 'ask'
  | 'intake'
  | 'plan'
  | 'learn'
  | 'review'
  | 'knowledge'
  | 'progress'
  | 'settings'

interface UiState {
  route: Route
  topic: string
  intakeTopic: string
  intake: IntakeResult | null
  answers: Record<string, string>
  destinationId: string
  sessionMinutes: number
  plan: PlanResult | null
  brief: TopicBrief | null
  savedTopic: SavedTopic | null
  saveWarnings: string[]
  activeTopicSlug: string
  dueCount: number

  setRoute: (route: Route) => void
  setDueCount: (count: number) => void
  startTopic: (topic: string) => void
  openTopic: (slug: string) => void
  setIntake: (intake: IntakeResult) => void
  setAnswer: (questionId: string, answer: string) => void
  setDestination: (id: string) => void
  setSessionMinutes: (minutes: number) => void
  setPlan: (plan: PlanResult | null) => void
  setBrief: (brief: TopicBrief | null) => void
  setSaved: (topic: SavedTopic, warnings: string[]) => void
  resetFlow: () => void
}

const initialFlow = {
  topic: '',
  intakeTopic: '',
  intake: null,
  answers: {},
  destinationId: '',
  sessionMinutes: 30,
  plan: null,
  brief: null,
  savedTopic: null,
  saveWarnings: [],
  activeTopicSlug: ''
}

export const useUi = create<UiState>((set) => ({
  route: 'home',
  ...initialFlow,
  dueCount: 0,

  setRoute: (route) => set({ route }),

  setDueCount: (dueCount) => set({ dueCount }),

  startTopic: (topic) => set({ ...initialFlow, topic, intakeTopic: topic, route: 'intake' }),

  openTopic: (activeTopicSlug) => set({ activeTopicSlug, route: 'learn' }),

  setIntake: (intake) =>
    set({
      intake,
      destinationId: intake.destinationOptions[0]?.id ?? '',
      answers: {}
    }),

  setAnswer: (questionId, answer) =>
    set((state) => ({
      answers: { ...state.answers, [questionId]: answer }
    })),

  setDestination: (destinationId) => set({ destinationId }),

  setSessionMinutes: (sessionMinutes) => set({ sessionMinutes }),

  setPlan: (plan) => set({ plan }),

  setBrief: (brief) => set({ brief }),

  setSaved: (savedTopic, saveWarnings) =>
    set({ savedTopic, saveWarnings, activeTopicSlug: savedTopic.slug }),

  resetFlow: () => set({ ...initialFlow })
}))

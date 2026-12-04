import { create } from 'zustand'
import type {
  ImpliedDepth,
  IntakeResult,
  PlanResult,
  SavedTopic,
  TopicBrief
} from '../../shared/learning'

export const CUSTOM_DESTINATION_ID = 'custom'

export type Route =
  | 'home'
  | 'profile'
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
  assumption: string
  assumptionConfirmed: boolean
  answers: Record<string, string>
  destinationId: string
  customDestination: string
  customDestinationDepth: ImpliedDepth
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
  setAssumption: (assumption: string) => void
  setAssumptionConfirmed: (confirmed: boolean) => void
  setAnswer: (questionId: string, answer: string) => void
  setDestination: (id: string) => void
  setCustomDestination: (label: string) => void
  setCustomDestinationDepth: (depth: ImpliedDepth) => void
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
  assumption: '',
  assumptionConfirmed: false,
  answers: {},
  destinationId: '',
  customDestination: '',
  customDestinationDepth: 'working' as ImpliedDepth,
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
      assumption: intake.assumptions,
      assumptionConfirmed: false,
      destinationId: intake.destinationOptions[0]?.id ?? '',
      customDestination: '',
      customDestinationDepth: 'working',
      answers: {}
    }),

  setAssumption: (assumption) => set({ assumption, assumptionConfirmed: false }),

  setAssumptionConfirmed: (assumptionConfirmed) => set({ assumptionConfirmed }),

  setAnswer: (questionId, answer) =>
    set((state) => ({
      answers: { ...state.answers, [questionId]: answer }
    })),

  setDestination: (destinationId) => set({ destinationId }),

  setCustomDestination: (customDestination) =>
    set({ customDestination, destinationId: CUSTOM_DESTINATION_ID }),

  setCustomDestinationDepth: (customDestinationDepth) =>
    set({ customDestinationDepth, destinationId: CUSTOM_DESTINATION_ID }),

  setSessionMinutes: (sessionMinutes) => set({ sessionMinutes }),

  setPlan: (plan) => set({ plan }),

  setBrief: (brief) => set({ brief }),

  setSaved: (savedTopic, saveWarnings) =>
    set({ savedTopic, saveWarnings, activeTopicSlug: savedTopic.slug }),

  resetFlow: () => set({ ...initialFlow })
}))

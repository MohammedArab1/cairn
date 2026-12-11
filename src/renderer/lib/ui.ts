import { create } from 'zustand'
import type {
  GoalArea,
  ImpliedDepth,
  IntakeResult,
  PlanResult,
  SavedTopic,
  SearchSource,
  TopicBrief
} from '../../shared/learning'

export const CUSTOM_DESTINATION_ID = 'custom'

export type Route =
  | 'home'
  | 'goal-setup'
  | 'goal-plan'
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
  activeGoalId: string
  activeAreaId: string
  goalPlan: PlanResult | null
  goalPlanArea: GoalArea | null
  goalPlanSources: SearchSource[]
  goalPlanTitle: string
  dueCount: number

  setRoute: (route: Route) => void
  setDueCount: (count: number) => void
  setActiveGoal: (goalId: string) => void
  startTopic: (topic: string) => void
  openTopic: (slug: string) => void
  startGoalLesson: (goalId: string, areaId: string, title: string) => void
  setGoalPlan: (plan: PlanResult, area: GoalArea, sources?: SearchSource[]) => void
  clearGoalPlan: () => void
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
  activeTopicSlug: '',
  activeGoalId: '',
  activeAreaId: '',
  goalPlan: null,
  goalPlanArea: null,
  goalPlanSources: [],
  goalPlanTitle: ''
}

export const useUi = create<UiState>((set) => ({
  route: 'home',
  ...initialFlow,
  dueCount: 0,

  setRoute: (route) => set({ route }),

  setDueCount: (dueCount) => set({ dueCount }),

  setActiveGoal: (activeGoalId) => set({ activeGoalId }),

  startTopic: (topic) => set({ ...initialFlow, topic, intakeTopic: topic, route: 'intake' }),

  openTopic: (activeTopicSlug) => set({ activeTopicSlug, route: 'learn' }),

  startGoalLesson: (activeGoalId, activeAreaId, goalPlanTitle) =>
    set({
      activeGoalId,
      activeAreaId,
      goalPlanTitle,
      goalPlan: null,
      goalPlanArea: null,
      goalPlanSources: [],
      route: 'goal-plan'
    }),

  setGoalPlan: (goalPlan, goalPlanArea, goalPlanSources = []) =>
    set({ goalPlan, goalPlanArea, goalPlanSources }),

  clearGoalPlan: () =>
    set({
      goalPlan: null,
      goalPlanArea: null,
      goalPlanSources: [],
      goalPlanTitle: '',
      activeAreaId: ''
    }),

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

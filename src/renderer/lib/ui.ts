import { create } from 'zustand'

export type Route = 'home' | 'intake' | 'plan' | 'learn' | 'review' | 'knowledge' | 'settings'

interface UiState {
  route: Route
  topic: string
  setRoute: (route: Route) => void
  startTopic: (topic: string) => void
}

export const useUi = create<UiState>((set) => ({
  route: 'home',
  topic: '',
  setRoute: (route) => set({ route }),
  startTopic: (topic) => set({ topic, route: 'intake' })
}))

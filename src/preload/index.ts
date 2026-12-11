import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { IPC } from '../shared/ipc'
import type { LessonDeltaEvent, ProfileDeltaEvent, QuickDeltaEvent } from '../shared/learning'
import type { Api, Settings } from '../shared/types'

const api: Api = {
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    set: (settings: Settings) => ipcRenderer.invoke(IPC.settingsSet, settings)
  },
  key: {
    status: () => ipcRenderer.invoke(IPC.keyStatus),
    set: (key: string) => ipcRenderer.invoke(IPC.keySet, key),
    clear: () => ipcRenderer.invoke(IPC.keyClear)
  },
  provider: {
    models: (settings?: Settings) => ipcRenderer.invoke(IPC.providerModels, settings),
    test: (settings?: Settings) => ipcRenderer.invoke(IPC.providerTest, settings)
  },
  ai: {
    intake: (topic: string) => ipcRenderer.invoke(IPC.aiIntake, topic),
    plan: (input) => ipcRenderer.invoke(IPC.aiPlan, input)
  },
  goals: {
    list: () => ipcRenderer.invoke(IPC.goalsList),
    active: (goalId?: string) => ipcRenderer.invoke(IPC.goalsActive, goalId),
    create: (input) => ipcRenderer.invoke(IPC.goalsCreate, input),
    updateArea: (input) => ipcRenderer.invoke(IPC.goalsUpdateArea, input),
    feedback: (input) => ipcRenderer.invoke(IPC.goalsFeedback, input),
    questions: (input) => ipcRenderer.invoke(IPC.goalsQuestions, input),
    generateMap: (input) => ipcRenderer.invoke(IPC.goalsGenerateMap, input),
    plan: (input) => ipcRenderer.invoke(IPC.goalsPlan, input),
    savePlan: (input) => ipcRenderer.invoke(IPC.goalsSavePlan, input)
  },
  topics: {
    list: () => ipcRenderer.invoke(IPC.topicsList),
    savePlan: (input) => ipcRenderer.invoke(IPC.topicsSavePlan, input)
  },
  reviews: {
    due: () => ipcRenderer.invoke(IPC.reviewsDue),
    count: () => ipcRenderer.invoke(IPC.reviewsCount),
    grade: (nodeId: string, answer: string) =>
      ipcRenderer.invoke(IPC.reviewsGrade, nodeId, answer),
    snooze: (nodeId: string, days?: number) =>
      ipcRenderer.invoke(IPC.reviewsSnooze, nodeId, days)
  },
  knowledge: {
    count: () => ipcRenderer.invoke(IPC.knowledgeCount),
    list: (filters) => ipcRenderer.invoke(IPC.knowledgeList, filters),
    detail: (nodeId: string) => ipcRenderer.invoke(IPC.knowledgeDetail, nodeId),
    updateLabel: (nodeId: string, label: string) =>
      ipcRenderer.invoke(IPC.knowledgeUpdateLabel, nodeId, label),
    mark: (nodeId: string, result) =>
      ipcRenderer.invoke(IPC.knowledgeMark, nodeId, result),
    setMastery: (nodeId: string, state) =>
      ipcRenderer.invoke(IPC.knowledgeSetMastery, nodeId, state),
    addNode: (input) => ipcRenderer.invoke(IPC.knowledgeAddNode, input),
    addEdge: (fromId: string, toId: string, kind) =>
      ipcRenderer.invoke(IPC.knowledgeAddEdge, fromId, toId, kind),
    removeEdge: (fromId: string, toId: string, kind) =>
      ipcRenderer.invoke(IPC.knowledgeRemoveEdge, fromId, toId, kind),
    archive: (nodeId: string) => ipcRenderer.invoke(IPC.knowledgeArchive, nodeId),
    delete: (nodeId: string) => ipcRenderer.invoke(IPC.knowledgeDelete, nodeId)
  },
  placement: {
    start: (topicSlug: string) => ipcRenderer.invoke(IPC.placementStart, topicSlug),
    answer: (sessionId: string, answer: string) =>
      ipcRenderer.invoke(IPC.placementAnswer, sessionId, answer),
    stop: (sessionId: string) => ipcRenderer.invoke(IPC.placementStop, sessionId)
  },
  recommend: {
    get: (force?: boolean) => ipcRenderer.invoke(IPC.recommendGet, force)
  },
  metrics: {
    overview: () => ipcRenderer.invoke(IPC.metricsOverview),
    rate: (metricId: number, rating: number, note: string) =>
      ipcRenderer.invoke(IPC.metricsRate, metricId, rating, note),
    export: () => ipcRenderer.invoke(IPC.metricsExport)
  },
  quick: {
    ask: (input) => ipcRenderer.invoke(IPC.quickAsk, input),
    capture: (input) => ipcRenderer.invoke(IPC.quickCapture, input),
    onDelta: (callback) => {
      const listener = (_event: IpcRendererEvent, payload: QuickDeltaEvent): void =>
        callback(payload)
      ipcRenderer.on(IPC.quickDelta, listener)
      return () => ipcRenderer.removeListener(IPC.quickDelta, listener)
    }
  },
  profile: {
    get: () => ipcRenderer.invoke(IPC.profileGet),
    chat: (input) => ipcRenderer.invoke(IPC.profileChat, input),
    capture: (input) => ipcRenderer.invoke(IPC.profileCapture, input),
    apply: (input) => ipcRenderer.invoke(IPC.profileApply, input),
    prepareVerification: () => ipcRenderer.invoke(IPC.profilePrepareVerification),
    gradeVerification: (input) => ipcRenderer.invoke(IPC.profileGradeVerification, input),
    onDelta: (callback) => {
      const listener = (_event: IpcRendererEvent, payload: ProfileDeltaEvent): void =>
        callback(payload)
      ipcRenderer.on(IPC.profileDelta, listener)
      return () => ipcRenderer.removeListener(IPC.profileDelta, listener)
    }
  },
  data: {
    export: () => ipcRenderer.invoke(IPC.dataExport),
    backup: () => ipcRenderer.invoke(IPC.dataBackup),
    restore: () => ipcRenderer.invoke(IPC.dataRestore),
    reset: () => ipcRenderer.invoke(IPC.dataReset)
  },
  search: {
    test: (query?: string, settings?: Settings) =>
      ipcRenderer.invoke(IPC.searchTest, query, settings),
    keys: () => ipcRenderer.invoke(IPC.searchKeysStatus),
    setKey: (provider, key) => ipcRenderer.invoke(IPC.searchKeySet, provider, key),
    clearKey: (provider) => ipcRenderer.invoke(IPC.searchKeyClear, provider)
  },
  lessons: {
    workspace: (slug: string) => ipcRenderer.invoke(IPC.lessonsWorkspace, slug),
    open: (slug: string, stepId: string) => ipcRenderer.invoke(IPC.lessonsOpen, slug, stepId),
    begin: (sessionId: string) => ipcRenderer.invoke(IPC.lessonsBegin, sessionId),
    send: (sessionId: string, content: string) =>
      ipcRenderer.invoke(IPC.lessonsSend, sessionId, content),
    grade: (sessionId: string, answer: string) =>
      ipcRenderer.invoke(IPC.lessonsGrade, sessionId, answer),
    complete: (sessionId: string) =>
      ipcRenderer.invoke(IPC.lessonsComplete, sessionId),
    setMastery: (sessionId: string, state) =>
      ipcRenderer.invoke(IPC.lessonsSetMastery, sessionId, state),
    applyWriteback: (input) => ipcRenderer.invoke(IPC.lessonsApplyWriteback, input),
    onDelta: (callback) => {
      const listener = (_event: IpcRendererEvent, payload: LessonDeltaEvent): void =>
        callback(payload)
      ipcRenderer.on(IPC.lessonDelta, listener)
      return () => ipcRenderer.removeListener(IPC.lessonDelta, listener)
    }
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo),
    resetPrompts: () => ipcRenderer.invoke(IPC.appResetPrompts),
    openDataFolder: () => ipcRenderer.invoke(IPC.appOpenDataFolder)
  }
}

contextBridge.exposeInMainWorld('api', api)

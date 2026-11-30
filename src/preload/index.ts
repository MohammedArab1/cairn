import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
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
  topics: {
    savePlan: (input) => ipcRenderer.invoke(IPC.topicsSavePlan, input)
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo),
    openDataFolder: () => ipcRenderer.invoke(IPC.appOpenDataFolder)
  }
}

contextBridge.exposeInMainWorld('api', api)

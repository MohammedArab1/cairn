export const IPC = {
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  keyStatus: 'key:status',
  keySet: 'key:set',
  keyClear: 'key:clear',
  providerModels: 'provider:models',
  providerTest: 'provider:test',
  aiIntake: 'ai:intake',
  aiPlan: 'ai:plan',
  topicsSavePlan: 'topics:save-plan',
  appInfo: 'app:info',
  appOpenDataFolder: 'app:open-data-folder'
} as const

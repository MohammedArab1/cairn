import type {
  IntakeResponse,
  PlanRequest,
  PlanResponse,
  SavePlanInput,
  SavePlanResponse
} from './learning'

export type ProviderId = 'opencode-go' | 'openai-compatible' | 'mock'

export interface Settings {
  provider: ProviderId
  baseUrl: string
  model: string
  streaming: boolean
  explanationStyle: 'examples-first' | 'theory-first'
  correctionTone: 'gentle' | 'direct'
  defaultSessionMinutes: number
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'opencode-go',
  baseUrl: 'https://opencode.ai/inference/go/openai/v1',
  model: 'deepseek-v4.1-flash',
  streaming: true,
  explanationStyle: 'examples-first',
  correctionTone: 'direct',
  defaultSessionMinutes: 30
}

export interface ModelInfo {
  id: string
  name: string
  context?: number
  structuredOutput?: boolean
}

export interface KeyStatus {
  hasKey: boolean
  encryptionAvailable: boolean
}

export interface AppInfo {
  version: string
  electron: string
  node: string
  chrome: string
  platform: string
  dataDir: string
  dbPath: string
  dbVersion: number
  dbTables: number
  sqliteDriver: string
  nodeSqlite: boolean
  promptsDir: string
  promptCount: number
}

export interface TestResult {
  ok: boolean
  message: string
  latencyMs?: number
  model?: string
  reply?: string
}

export interface ModelsResult {
  models: ModelInfo[]
  error?: string
}

export interface SaveResult {
  ok: boolean
  error?: string
  settings?: Settings
}

export interface Api {
  settings: {
    get(): Promise<Settings>
    set(settings: Settings): Promise<SaveResult>
  }
  key: {
    status(): Promise<KeyStatus>
    set(key: string): Promise<SaveResult>
    clear(): Promise<SaveResult>
  }
  provider: {
    models(settings?: Settings): Promise<ModelsResult>
    test(settings?: Settings): Promise<TestResult>
  }
  ai: {
    intake(topic: string): Promise<IntakeResponse>
    plan(input: PlanRequest): Promise<PlanResponse>
  }
  topics: {
    savePlan(input: SavePlanInput): Promise<SavePlanResponse>
  }
  app: {
    info(): Promise<AppInfo>
    openDataFolder(): Promise<void>
  }
}

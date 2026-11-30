import type { ModelInfo } from '../../shared/types'

export type ChatRole = 'system' | 'user' | 'assistant'

export interface ChatMessage {
  role: ChatRole
  content: string
}

export interface ChatRequest {
  model: string
  messages: ChatMessage[]
  maxTokens?: number
  temperature?: number
}

export interface ChatResponse {
  text: string
  usage?: {
    inputTokens?: number
    outputTokens?: number
  }
}

export interface ProviderOptions {
  baseUrl: string
  apiKey: string | null
  userAgent: string
  sessionId: string
}

export interface StreamHandlers {
  onDelta: (delta: string) => void
  signal?: AbortSignal
}

export interface Provider {
  readonly kind: 'opencode-go' | 'openai-compatible' | 'mock'
  listModels(): Promise<ModelInfo[]>
  chat(request: ChatRequest): Promise<ChatResponse>
  streamChat(request: ChatRequest, handlers: StreamHandlers): Promise<ChatResponse>
}

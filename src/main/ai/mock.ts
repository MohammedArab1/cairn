import type { ModelInfo } from '../../shared/types'
import type { ChatRequest, ChatResponse, Provider } from './provider'

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export class MockProvider implements Provider {
  readonly kind = 'mock' as const

  async listModels(): Promise<ModelInfo[]> {
    return [{ id: 'mock-1', name: 'Mock model (no network)', structuredOutput: true }]
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    await delay(250)
    const last = request.messages.at(-1)?.content ?? ''
    return {
      text: `Mock reply. You said: ${last.slice(0, 200)}`
    }
  }
}

import type { ModelInfo } from '../../shared/types'
import type {
  ChatRequest,
  ChatResponse,
  Provider,
  ProviderOptions,
  StreamHandlers
} from './provider'

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null
    }
  }>
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
  }
}

export class OpenAICompatibleProvider implements Provider {
  constructor(
    public readonly kind: 'opencode-go' | 'openai-compatible',
    private readonly options: ProviderOptions
  ) {}

  private baseUrl(): string {
    return this.options.baseUrl.replace(/\/+$/, '')
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': this.options.userAgent,
      'x-opencode-session': this.options.sessionId
    }

    if (this.options.apiKey) {
      headers.Authorization = `Bearer ${this.options.apiKey}`
    }

    return headers
  }

  async listModels(): Promise<ModelInfo[]> {
    const response = await fetch(`${this.baseUrl()}/models`, {
      headers: this.headers(),
      signal: AbortSignal.timeout(45_000)
    })

    if (!response.ok) throw new Error(await describeError(response))

    const payload = (await response.json()) as { data?: unknown }
    const rows = Array.isArray(payload.data) ? payload.data : []

    return rows
      .map((row): ModelInfo | null => {
        if (typeof row !== 'object' || row === null) return null
        const item = row as Record<string, unknown>
        const id = typeof item.id === 'string' ? item.id : ''
        if (!id) return null

        const type = typeof item.type === 'string' ? item.type : 'chat'
        if (type !== 'chat' || /embedding|decision/i.test(id)) return null

        const limit = item.limit as Record<string, unknown> | undefined
        const capabilities = item.capabilities as Record<string, unknown> | undefined

        return {
          id,
          name: typeof item.name === 'string' ? item.name : id,
          context: typeof limit?.context === 'number' ? limit.context : undefined,
          structuredOutput: capabilities?.structured_output === true
        }
      })
      .filter((model): model is ModelInfo => model !== null)
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const response = await fetch(`${this.baseUrl()}/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: request.temperature
      }),
      signal: AbortSignal.timeout(60_000)
    })

    if (!response.ok) throw new Error(await describeError(response))

    const payload = (await response.json()) as ChatCompletionResponse
    const text = payload.choices?.[0]?.message?.content ?? ''

    return {
      text,
      usage: payload.usage
        ? {
            inputTokens: payload.usage.prompt_tokens,
            outputTokens: payload.usage.completion_tokens
          }
        : undefined
    }
  }

  async streamChat(request: ChatRequest, handlers: StreamHandlers): Promise<ChatResponse> {
    const response = await fetch(`${this.baseUrl()}/chat/completions`, {
      method: 'POST',
      headers: { ...this.headers(), Accept: 'text/event-stream' },
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: request.temperature,
        stream: true
      }),
      signal: handlers.signal ?? AbortSignal.timeout(180_000)
    })

    if (!response.ok) throw new Error(await describeError(response))
    if (!response.body) throw new Error('The provider returned an empty stream.')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let text = ''

    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        let newline = buffer.indexOf('\n')

        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim()
          buffer = buffer.slice(newline + 1)

          if (line.startsWith('data:')) {
            const data = line.slice(5).trim()
            if (data && data !== '[DONE]') {
              try {
                const payload = JSON.parse(data) as {
                  choices?: Array<{ delta?: { content?: string | null } }>
                }
                const delta = payload.choices?.[0]?.delta?.content
                if (typeof delta === 'string' && delta.length > 0) {
                  text += delta
                  handlers.onDelta(delta)
                }
              } catch {
                // Keep-alive comments and partial frames are ignored.
              }
            }
          }

          newline = buffer.indexOf('\n')
        }
      }
    } finally {
      reader.releaseLock()
    }

    if (!text.trim()) throw new Error('The provider returned an empty reply.')

    return { text }
  }
}

async function describeError(response: Response): Promise<string> {
  let body = ''
  try {
    body = (await response.text()).slice(0, 500)
  } catch {
    body = ''
  }

  if (response.status === 401) {
    return 'The API key was rejected (401). Check the key in the OpenCode console.'
  }
  if (response.status === 403) {
    return `The key is valid but is not covered by a Go subscription (403). ${body}`.trim()
  }
  if (response.status === 429) {
    return 'The provider is rate-limiting requests (429). Wait a moment and try again.'
  }

  return `The provider returned ${response.status}. ${body}`.trim()
}

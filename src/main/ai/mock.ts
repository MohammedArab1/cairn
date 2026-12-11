import type { ModelInfo } from '../../shared/types'
import type { ChatRequest, ChatResponse, Provider, StreamHandlers } from './provider'

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export function mockLessonText(): string {
  return [
    'Let us take this step slowly.',
    '',
    'Start with the smallest concrete case. Name the question in plain words, then ask what would have to be true for the usual answer to be wrong.',
    '',
    'A useful habit here is to separate what the text says from what later readers inferred from it. Those are different claims, and mixing them is where most confusion starts.',
    '',
    'When you are ready, mark this lesson as seen and keep moving. If you want to test yourself, use the optional check. The check is not a gate.'
  ].join('\n')
}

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

  async streamChat(request: ChatRequest, handlers: StreamHandlers): Promise<ChatResponse> {
    const isLesson = request.messages.some((message) =>
      message.content.includes('Teach this step now')
    )
    const isProfile = request.messages.some((message) =>
      message.content.includes('# Background interview')
    )
    const turns = request.messages.filter((message) => message.role === 'user').length
    const text = isLesson
      ? mockLessonText()
      : isProfile
        ? turns <= 1
          ? 'What have you built with that recently, and which parts do you still look up?'
          : 'What is one thing nearby that you avoid because you have not done it before?'
        : 'Mock reply. This is a simulated streamed answer for interface testing only.'

    const chunks = text.match(/\S+\s*/g) ?? [text]
    for (const chunk of chunks) {
      if (handlers.signal?.aborted) throw new Error('Cancelled')
      handlers.onDelta(chunk)
      await delay(12)
    }

    return { text }
  }
}

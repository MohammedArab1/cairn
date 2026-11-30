import { createServer } from 'http'
import { once } from 'events'
import { describe, expect, it } from 'vitest'
import { MockProvider } from '../src/main/ai/mock'
import { OpenAICompatibleProvider } from '../src/main/ai/openai'

describe('streaming', () => {
  it('streams the mock lesson in chunks', async () => {
    const provider = new MockProvider()
    const chunks: string[] = []

    const response = await provider.streamChat(
      {
        model: 'mock-1',
        messages: [{ role: 'user', content: 'Teach this step now.' }]
      },
      { onDelta: (delta) => chunks.push(delta) }
    )

    expect(chunks.join('')).toBe(response.text)
    expect(response.text).toContain('Let us take this step slowly')
    expect(chunks.length).toBeGreaterThan(10)
  })

  it('parses OpenAI-compatible SSE frames', async () => {
    const server = createServer((_request, response) => {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache'
      })
      response.write('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n')
      response.write('data: {"choices":[{"delta":{"content":" world"}}]}\n\n')
      response.write('data: [DONE]\n\n')
      response.end()
    })

    server.listen(0, '127.0.0.1')
    await once(server, 'listening')

    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('No test server port')

    const provider = new OpenAICompatibleProvider('openai-compatible', {
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      apiKey: null,
      userAgent: 'cairn-test',
      sessionId: 'test-session'
    })

    const chunks: string[] = []
    const response = await provider.streamChat(
      { model: 'test-model', messages: [{ role: 'user', content: 'hi' }] },
      { onDelta: (delta) => chunks.push(delta) }
    )

    expect(response.text).toBe('Hello world')
    expect(chunks.join('')).toBe('Hello world')

    await new Promise<void>((resolve) => server.close(() => resolve()))
  })
})

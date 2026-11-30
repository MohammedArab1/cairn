import { app } from 'electron'
import { randomUUID } from 'crypto'
import type { Settings } from '../../shared/types'
import { getApiKey } from '../keys'
import { MockProvider } from './mock'
import { OpenAICompatibleProvider } from './openai'
import type { Provider } from './provider'

export async function createProvider(
  settings: Settings,
  options: { requireKey?: boolean; sessionId?: string } = {}
): Promise<Provider> {
  if (settings.provider === 'mock') return new MockProvider()

  const apiKey = await getApiKey()
  if (options.requireKey && !apiKey) {
    throw new Error('No API key saved. Add one in Settings.')
  }

  return new OpenAICompatibleProvider(settings.provider, {
    baseUrl: settings.baseUrl,
    apiKey,
    userAgent: `Cairn/${app.getVersion()}`,
    sessionId: options.sessionId ?? randomUUID()
  })
}

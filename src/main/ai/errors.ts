import type { AiError, AiErrorCode } from '../../shared/learning'

export class AiActionError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
    public readonly detail?: string
  ) {
    super(message)
    this.name = 'AiActionError'
  }
}

export function toAiError(error: unknown): AiError {
  if (error instanceof AiActionError) {
    return { code: error.code, message: error.message, detail: error.detail }
  }

  const message = error instanceof Error ? error.message : String(error)
  if (/No API key/i.test(message)) {
    return { code: 'no_key', message: 'No API key saved. Add one in Settings.' }
  }

  return { code: 'provider', message }
}

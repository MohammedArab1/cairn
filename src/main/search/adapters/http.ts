export async function fetchJson<T>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 6000
): Promise<T> {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs)
  })

  if (!response.ok) {
    const body = (await response.text().catch(() => '')).slice(0, 200)
    throw new Error(`HTTP ${response.status}${body ? `: ${body}` : ''}`)
  }

  return (await response.json()) as T
}

export async function fetchText(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 6000
): Promise<string> {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs)
  })

  if (!response.ok) {
    const body = (await response.text().catch(() => '')).slice(0, 200)
    throw new Error(`HTTP ${response.status}${body ? `: ${body}` : ''}`)
  }

  return response.text()
}

export function sourceHeaders(context: {
  userAgent: string
  accept?: string
}): Record<string, string> {
  return {
    'User-Agent': context.userAgent,
    Accept: context.accept ?? 'application/json'
  }
}

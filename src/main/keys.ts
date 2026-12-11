import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { SearchKeyProvider, SearchKeyStatus } from '../shared/types'

function credentialsPath(): string {
  return join(app.getPath('userData'), 'credentials.bin')
}

function searchCredentialsPath(): string {
  return join(app.getPath('userData'), 'search-credentials.bin')
}

interface SearchCredentials {
  github: string | null
  stackexchange: string | null
}

async function readSearchCredentials(): Promise<SearchCredentials> {
  if (!existsSync(searchCredentialsPath())) {
    return { github: null, stackexchange: null }
  }

  try {
    const encrypted = readFileSync(searchCredentialsPath())
    const decrypted = await safeStorage.decryptStringAsync(encrypted)
    const parsed = JSON.parse(decrypted.result) as Partial<SearchCredentials>
    return {
      github: typeof parsed.github === 'string' ? parsed.github : null,
      stackexchange:
        typeof parsed.stackexchange === 'string' ? parsed.stackexchange : null
    }
  } catch {
    return { github: null, stackexchange: null }
  }
}

async function writeSearchCredentials(credentials: SearchCredentials): Promise<void> {
  if (!credentials.github && !credentials.stackexchange) {
    if (existsSync(searchCredentialsPath())) unlinkSync(searchCredentialsPath())
    return
  }

  if (!(await encryptionAvailable())) {
    throw new Error(
      'The operating system encryption service is not available, so search keys cannot be stored safely.'
    )
  }

  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(credentials))
  writeFileSync(searchCredentialsPath(), encrypted, { mode: 0o600 })
}

export async function getSearchKeys(): Promise<SearchCredentials> {
  return readSearchCredentials()
}

export async function setSearchKey(provider: SearchKeyProvider, key: string): Promise<void> {
  const trimmed = key.trim()
  if (!trimmed) throw new Error('The key is empty.')

  const credentials = await readSearchCredentials()
  credentials[provider] = trimmed
  await writeSearchCredentials(credentials)
}

export async function clearSearchKey(provider: SearchKeyProvider): Promise<void> {
  const credentials = await readSearchCredentials()
  credentials[provider] = null
  await writeSearchCredentials(credentials)
}

export async function searchKeyStatus(): Promise<SearchKeyStatus> {
  const credentials = await readSearchCredentials()
  return {
    github: Boolean(credentials.github),
    stackexchange: Boolean(credentials.stackexchange),
    encryptionAvailable: await encryptionAvailable()
  }
}

export async function encryptionAvailable(): Promise<boolean> {
  try {
    return await safeStorage.isAsyncEncryptionAvailable()
  } catch {
    return false
  }
}

export function hasApiKey(): boolean {
  return existsSync(credentialsPath())
}

export async function setApiKey(key: string): Promise<void> {
  const trimmed = key.trim()
  if (!trimmed) throw new Error('The key is empty.')

  if (!(await encryptionAvailable())) {
    throw new Error('The operating system encryption service is not available, so the key cannot be stored safely.')
  }

  const encrypted = await safeStorage.encryptStringAsync(trimmed)
  writeFileSync(credentialsPath(), encrypted, { mode: 0o600 })
}

export async function getApiKey(): Promise<string | null> {
  if (!existsSync(credentialsPath())) return null

  try {
    const encrypted = readFileSync(credentialsPath())
    const decrypted = await safeStorage.decryptStringAsync(encrypted)

    if (decrypted.shouldReEncrypt) {
      const rotated = await safeStorage.encryptStringAsync(decrypted.result)
      writeFileSync(credentialsPath(), rotated, { mode: 0o600 })
    }

    return decrypted.result
  } catch {
    return null
  }
}

export function clearApiKey(): void {
  if (existsSync(credentialsPath())) unlinkSync(credentialsPath())
}

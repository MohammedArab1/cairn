import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'

function credentialsPath(): string {
  return join(app.getPath('userData'), 'credentials.bin')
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

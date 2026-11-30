import type { Settings } from '../../shared/types'

export function resolveEffectiveSettings(settings: Settings): Settings {
  return process.argv.includes('--mock-ai') ? { ...settings, provider: 'mock' } : settings
}

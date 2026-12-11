import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'

export const PROMPT_FILES = [
  'system',
  'quick',
  'quick-capture',
  'profile',
  'profile-capture',
  'profile-verify',
  'intake',
  'plan',
  'goal-intake',
  'goal-map',
  'goal-plan',
  'teach',
  'grade',
  'diagnose',
  'writeback',
  'source-relevance',
  'recommend'
] as const

export function promptsSourceDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'prompts')
    : join(app.getAppPath(), 'resources', 'prompts')
}

export function promptsTargetDir(): string {
  return join(app.getPath('userData'), 'data', 'prompts')
}

export function ensurePrompts(): { dir: string; count: number } {
  const source = promptsSourceDir()
  const target = promptsTargetDir()
  mkdirSync(target, { recursive: true })

  for (const name of PROMPT_FILES) {
    const from = join(source, `${name}.md`)
    const to = join(target, `${name}.md`)
    if (existsSync(from) && !existsSync(to)) copyFileSync(from, to)
  }

  return { dir: target, count: countPromptFiles() }
}

export function countPromptFiles(): number {
  try {
    return readdirSync(promptsTargetDir()).filter((file) => file.endsWith('.md')).length
  } catch {
    return 0
  }
}

export function resetPrompts(): { dir: string; count: number } {
  const source = promptsSourceDir()
  const target = promptsTargetDir()
  mkdirSync(target, { recursive: true })

  for (const name of PROMPT_FILES) {
    const from = join(source, `${name}.md`)
    const to = join(target, `${name}.md`)
    if (existsSync(from)) copyFileSync(from, to)
  }

  return { dir: target, count: countPromptFiles() }
}

export function readPromptFile(name: string): string {
  const target = join(promptsTargetDir(), `${name}.md`)
  if (existsSync(target)) return readFileSync(target, 'utf8')
  return readFileSync(join(promptsSourceDir(), `${name}.md`), 'utf8')
}

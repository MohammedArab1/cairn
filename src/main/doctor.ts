import { app } from 'electron'
import { runIntake, runPlan } from './ai/actions'
import { createProvider } from './ai/factory'
import { runGoalIntake, runGoalMap } from './ai/goals'
import { encryptionAvailable, hasApiKey } from './keys'
import { countPromptFiles, promptsTargetDir } from './prompts'
import { dbInfo, getDataDir, getDb } from './store/db'
import { getSettings } from './store/settings'

function nodeSqliteAvailable(): boolean {
  const getBuiltin = (process as NodeJS.Process & { getBuiltinModule?: (id: string) => unknown })
    .getBuiltinModule
  const builtin = getBuiltin?.('node:sqlite') as { DatabaseSync?: unknown } | undefined
  return Boolean(builtin?.DatabaseSync)
}

export async function runDoctor(): Promise<void> {
  const database = dbInfo()
  const settings = getSettings()

  const report: Record<string, unknown> = {
    app: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: `${process.platform}-${process.arch}`,
    packaged: app.isPackaged,
    dataDir: getDataDir(),
    database: {
      path: database.path,
      schemaVersion: database.version,
      tables: database.tables
    },
    prompts: {
      dir: promptsTargetDir(),
      count: countPromptFiles()
    },
    key: {
      present: hasApiKey(),
      encryptionAvailable: await encryptionAvailable()
    },
    nodeSqlite: nodeSqliteAvailable(),
    settings
  }

  try {
    const mock = await createProvider({ ...settings, provider: 'mock' }, { sessionId: 'doctor' })
    const reply = await mock.chat({
      model: 'mock-1',
      messages: [{ role: 'user', content: 'ping' }]
    })
    report.mockProvider = { ok: true, reply: reply.text }
  } catch (error) {
    report.mockProvider = {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }

  try {
    const provider = await createProvider(settings, { sessionId: 'doctor' })
    const models = await provider.listModels()
    report.models = {
      ok: true,
      count: models.length,
      sample: models.slice(0, 6).map((model) => model.id)
    }
  } catch (error) {
    report.models = {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }

  try {
    const mockSettings = { ...settings, provider: 'mock' as const }
    const intake = await runIntake(getDb(), mockSettings, 'The Dhu al-Qarnayn debate')
    const plan = await runPlan(getDb(), mockSettings, {
      topic: 'The Dhu al-Qarnayn debate',
      intake,
      destination: intake.destinationOptions[0],
      answers: intake.questions.map((question) => ({
        questionId: question.id,
        question: question.text,
        answer: question.options[0]
      })),
      sessionMinutes: 30
    })
    report.actions = {
      ok: true,
      intakeQuestions: intake.questions.length,
      destinationOptions: intake.destinationOptions.length,
      planSteps: plan.steps.length,
      firstStep: plan.steps[0]?.title ?? null
    }
  } catch (error) {
    report.actions = {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }

  try {
    const mockSettings = { ...settings, provider: 'mock' as const }
    const goal = 'I want to become a senior web developer and make better architecture decisions'
    const intakeResult = await runGoalIntake(getDb(), mockSettings, { goal })
    const answers = intakeResult.intake.questions.map((question) => ({
      questionId: question.id,
      question: question.text,
      answers: [question.options[0]]
    }))
    const mapResult = await runGoalMap(getDb(), mockSettings, { goal, answers })
    report.goalMap = {
      ok: true,
      title: mapResult.map.goalTitle,
      questions: intakeResult.intake.questions.length,
      areas: mapResult.map.areas.length,
      firstArea: mapResult.map.areas[0]?.title ?? null,
      sources: mapResult.sources.length
    }
  } catch (error) {
    report.goalMap = {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }

  console.log(JSON.stringify(report, null, 2))
  setTimeout(() => app.quit(), 100)
}

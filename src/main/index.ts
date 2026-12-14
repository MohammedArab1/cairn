import { app, BrowserWindow, dialog, shell } from 'electron'
import { mkdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { registerIpc } from './ipc'
import { ensurePrompts } from './prompts'
import { clearExpiredSearchCache } from './search/cache'
import { closeDatabase, getDb, openDatabase } from './store/db'
import { runDoctor } from './doctor'

app.setName(app.isPackaged ? 'Cairn' : 'Cairn Dev')

const isDoctor = process.argv.includes('--doctor')
const isWindowSmoke = process.argv.includes('--smoke-window')
const isMockFlow = process.argv.includes('--mock-ai')
let mainWindow: BrowserWindow | null = null

if (isWindowSmoke) {
  const smokeData = join(tmpdir(), 'cairn-smoke-data')
  rmSync(smokeData, { recursive: true, force: true })
  mkdirSync(smokeData, { recursive: true })
  app.setPath('userData', smokeData)
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Cairn',
    backgroundColor: '#faf8f4',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow = window

  if (!isWindowSmoke) {
    window.once('ready-to-show', () => window.show())
  }
  window.on('closed', () => {
    mainWindow = null
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const rendererUrl = process.env.ELECTRON_RENDERER_URL
  if (rendererUrl) {
    void window.loadURL(rendererUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}

async function runWindowSmoke(window: BrowserWindow): Promise<void> {
  const fail = (reason: string): void => {
    console.error('window smoke failed:', reason)
    app.exit(1)
  }

  const consoleErrors: string[] = []
  window.webContents.on('console-message', (details) => {
    const record = details as unknown as { level?: unknown; message?: unknown }
    if (record.level === 'error' || record.level === 3 || record.level === '3') {
      consoleErrors.push(String(record.message ?? ''))
    }
  })

  const evaluate = <T>(code: string): Promise<T> =>
    window.webContents.executeJavaScript(code) as Promise<T>

  const waitFor = async (expression: string, timeoutMs = 25_000): Promise<boolean> => {
    const started = Date.now()
    while (Date.now() - started < timeoutMs) {
      try {
        if (await evaluate<boolean>(expression)) return true
      } catch {
        // The page may still be loading.
      }
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
    return false
  }

  const capture = async (name: string): Promise<void> => {
    const image = await window.webContents.capturePage()
    const path = join(app.getPath('temp'), name)
    writeFileSync(path, image.toPNG())
    console.log('screenshot:', path)
  }

  const clickButton = (label: string): Promise<boolean> =>
    evaluate<boolean>(
      `(() => {
        const button = [...document.querySelectorAll('button')].find(
          (item) => item.textContent?.trim() === ${JSON.stringify(label)}
        )
        if (!button) return false
        button.click()
        return true
      })()`
    )

  const clickTestId = (id: string): Promise<boolean> =>
    evaluate<boolean>(
      `(() => {
        const element = document.querySelector('[data-testid="${id}"]')
        if (!(element instanceof HTMLElement)) return false
        element.click()
        return true
      })()`
    )

  window.webContents.on('did-fail-load', (_event, code, description, url) => {
    fail(`${code} ${description} ${url}`)
  })
  window.webContents.on('preload-error', (_event, path, error) => {
    fail(`preload ${path}: ${error.message}`)
  })

  window.webContents.once('did-finish-load', () => {
    void (async () => {
      try {
        const mounted = await waitFor(
          "(document.getElementById('root')?.childElementCount ?? 0) > 0"
        )
        if (!mounted) {
          fail('renderer did not mount')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 500))

        const result = await evaluate<{ rootChildren: number; bridge: string; heading: string }>(
          `({
            rootChildren: document.getElementById('root')?.childElementCount ?? 0,
            bridge: typeof window.api,
            heading: document.querySelector('h1')?.textContent ?? ''
          })`
        )

        console.log('renderer:', JSON.stringify(result))
        if (result.rootChildren === 0 || result.bridge !== 'object') {
          fail('renderer did not mount or the preload bridge is missing')
          return
        }

        await capture('cairn-smoke-home.png')

        if (!(await clickButton('Settings'))) {
          fail('settings navigation button not found')
          return
        }
        const settingsReady = await waitFor(
          "document.querySelector('h1')?.textContent === 'Settings'"
        )
        if (!settingsReady) {
          fail('settings screen did not render')
          return
        }
        const searchSettingsReady = await waitFor(
          `document.querySelector('[data-testid="search-test-button"]') !== null`
        )
        if (!searchSettingsReady) {
          fail('source settings did not load')
          return
        }
        await evaluate(
          `document.querySelector('[data-testid="search-test-panel"]')?.scrollIntoView({ block: 'center' })`
        )
        await capture('cairn-smoke-settings.png')

        if (!(await clickTestId('search-test-button'))) {
          fail('source test button not found')
          return
        }
        const searchResultReady = await waitFor(
          `document.querySelectorAll('[data-testid="source-item"]').length > 0`
        )
        if (!searchResultReady) {
          fail('source test did not return results')
          return
        }
        await capture('cairn-smoke-settings-sources.png')

        if (!(await clickTestId('search-backend-searxng'))) {
          fail('SearXNG backend option not found')
          return
        }
        const searxngFieldReady = await waitFor(
          `document.querySelector('[data-testid="searxng-url"]') !== null`
        )
        if (!searxngFieldReady) {
          fail('SearXNG URL field did not appear')
          return
        }
        const searxngUrl = await evaluate<string>(
          `document.querySelector('[data-testid="searxng-url"]')?.value ?? ''`
        )
        if (searxngUrl !== 'http://127.0.0.1:8080') {
          fail('SearXNG URL did not use the local default')
          return
        }
        await evaluate(
          `document.querySelector('[data-testid="searxng-url"]')?.scrollIntoView({ block: 'center' })`
        )
        await capture('cairn-smoke-settings-searxng.png')

        if (!isMockFlow) {
          app.quit()
          return
        }

        if (!(await clickButton('Home'))) {
          fail('home navigation button not found')
          return
        }
        const homeReady = await waitFor(
          `document.querySelector('[data-testid="home-start-goal"]') !== null`
        )
        if (!homeReady) {
          fail('goal-first home screen did not render')
          return
        }

        const startedGoal = await clickTestId('home-start-goal')
        if (!startedGoal) {
          fail('goal setup button not found')
          return
        }

        const goalFormReady = await waitFor(
          `document.querySelector('[data-testid="goal-input"]') !== null`
        )
        if (!goalFormReady) {
          fail('goal setup form did not render')
          return
        }

        const typedGoal = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="goal-input"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'I want to become a senior web developer and make better architecture decisions')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedGoal) {
          fail('goal input not found')
          return
        }

        if (!(await clickTestId('goal-questions'))) {
          fail('generate questions button not found')
          return
        }

        const questionsReady = await waitFor(
          `document.querySelectorAll('[data-testid="goal-question"]').length >= 3`
        )
        if (!questionsReady) {
          fail('the AI-generated questions did not render')
          return
        }
        const questionSources = await waitFor(
          `document.querySelector('[data-testid="sources-list"]') !== null`
        )
        if (!questionSources) {
          fail('the generated questions did not show sources')
          return
        }
        await capture('cairn-smoke-goal-questions.png')

        if (!(await clickButton('REST API'))) {
          fail('built-with option not found')
          return
        }
        if (!(await clickButton('A promotion'))) {
          fail('target option not found')
          return
        }

        const typedCustomAnswer = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="goal-custom-input"]')
            if (!(input instanceof HTMLInputElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'Design systems')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedCustomAnswer) {
          fail('could not type a custom goal answer')
          return
        }
        const customAddEnabled = await waitFor(
          `(() => {
            const button = document.querySelector('[data-testid="goal-custom-add"]')
            return button instanceof HTMLButtonElement && !button.disabled
          })()`
        )
        if (!customAddEnabled) {
          fail('custom goal answer button did not become enabled')
          return
        }
        if (!(await clickTestId('goal-custom-add'))) {
          fail('custom goal answer button not found')
          return
        }
        const customAnswerVisible = await waitFor(
          `document.querySelector('[data-testid="goal-custom-answer"]') !== null`
        )
        if (!customAnswerVisible) {
          fail('custom goal answer did not render')
          return
        }
        const selectionState = await evaluate<{
          options: number
          custom: number
          labels: string[]
        }>(
          `({
            options: document.querySelectorAll('[data-testid="goal-option"][aria-pressed="true"]').length,
            custom: document.querySelectorAll('[data-testid="goal-custom-answer"][aria-pressed="true"]').length,
            labels: [...document.querySelectorAll('[data-testid="goal-option"][aria-pressed="true"]')].map((item) => item.textContent?.trim() ?? '')
          })`
        )
        console.log('goal selections:', JSON.stringify(selectionState))
        if (selectionState.options < 2 || selectionState.custom < 1) {
          fail('custom answer replaced the option selections')
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-goal-custom-answer.png')

        const answeredAll = await evaluate<boolean>(
          `(() => {
            const questions = [...document.querySelectorAll('[data-testid="goal-question"]')]
            for (const question of questions) {
              const selected = question.querySelector('[aria-pressed="true"]')
              if (selected) continue
              const first = question.querySelector('[data-testid="goal-option"]')
              if (first instanceof HTMLElement) first.click()
            }
            return questions.length >= 3
          })()`
        )
        if (!answeredAll) {
          fail('could not answer every generated question')
          return
        }

        const answersEnabled = await waitFor(
          `(() => {
            const button = document.querySelector('[data-testid="goal-build"]')
            return button instanceof HTMLButtonElement && !button.disabled
          })()`
        )
        if (!answersEnabled) {
          fail('the build map button did not become enabled')
          return
        }

        const built = await clickTestId('goal-build')
        if (!built) {
          fail('build map button not found')
          return
        }

        const mapReady = await waitFor(
          `document.querySelectorAll('[data-testid="goal-draft-area"]').length >= 3`
        )
        if (!mapReady) {
          fail('goal map did not render')
          return
        }
        await capture('cairn-smoke-goal-map.png')

        const saved = await clickTestId('goal-save')
        if (!saved) {
          fail('save map button not found')
          return
        }

        const mapHomeReady = await waitFor(
          `document.querySelector('[data-testid="start-next-gap"]') !== null`
        )
        if (!mapHomeReady) {
          fail('goal map home did not render')
          return
        }
        const goalSources = await waitFor(
          `document.querySelector('[data-testid="sources-list"]') !== null`
        )
        if (!goalSources) {
          fail('the saved goal did not show sources')
          return
        }
        await capture('cairn-smoke-goal-home.png')

        const goalCount = getDb().prepare('SELECT COUNT(*) AS count FROM goals').get() as {
          count: number
        }
        const areaCount = getDb().prepare('SELECT COUNT(*) AS count FROM goal_areas').get() as {
          count: number
        }
        console.log('goal:', JSON.stringify({ goals: Number(goalCount.count), areas: Number(areaCount.count) }))
        if (Number(goalCount.count) < 1 || Number(areaCount.count) < 3) {
          fail('the goal and areas were not persisted')
          return
        }

        if (!(await clickButton('Enough'))) {
          fail('enough button not found')
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
        const enoughCount = getDb()
          .prepare("SELECT COUNT(*) AS count FROM goal_areas WHERE status = 'enough'")
          .get() as { count: number }
        if (Number(enoughCount.count) < 1) {
          fail('marking an area as enough did not persist')
          return
        }

        if (!(await clickTestId('start-next-gap'))) {
          fail('start next gap button not found')
          return
        }

        const planReady = await waitFor(
          `document.querySelector('[data-testid="goal-plan-start"]') !== null`
        )
        if (!planReady) {
          fail('goal plan did not render')
          return
        }
        const planSources = await waitFor(
          `document.querySelector('[data-testid="sources-list"]') !== null`
        )
        if (!planSources) {
          fail('the goal plan did not show sources')
          return
        }
        await capture('cairn-smoke-goal-plan.png')

        if (!(await clickTestId('goal-plan-start'))) {
          fail('goal plan start button not found')
          return
        }

        const lessonReady = await waitFor(
          `document.querySelectorAll('[data-testid="lesson-message"][data-role="assistant"]').length >= 1`,
          30_000
        )
        if (!lessonReady) {
          fail('the lesson did not stream its first message')
          return
        }
        const lessonSources = await waitFor(
          `document.querySelector('[data-testid="sources-list"]') !== null`
        )
        if (!lessonSources) {
          fail('the lesson message did not show sources')
          return
        }

        const topicSourceRow = getDb()
          .prepare('SELECT sources FROM topics ORDER BY created_at DESC, rowid DESC LIMIT 1')
          .get() as { sources: string }
        if (JSON.parse(topicSourceRow.sources).length < 1) {
          fail('the saved plan did not persist its sources')
          return
        }
        await capture('cairn-smoke-lesson-seen-before.png')

        if (!(await clickTestId('lesson-mark-seen'))) {
          fail('mark as seen button not found')
          return
        }

        const completeReady = await waitFor(
          `document.querySelector('[data-testid="lesson-complete"]') !== null`
        )
        if (!completeReady) {
          fail('lesson completion panel did not render')
          return
        }

        const stepRow = getDb()
          .prepare('SELECT status FROM steps ORDER BY position ASC LIMIT 1')
          .get() as { status: string }
        const seenCount = getDb()
          .prepare("SELECT COUNT(*) AS count FROM nodes WHERE mastery_state = 'seen'")
          .get() as { count: number }
        const masteryEventCount = getDb()
          .prepare('SELECT COUNT(*) AS count FROM mastery_events')
          .get() as { count: number }

        console.log(
          'seen lesson:',
          JSON.stringify({
            stepStatus: stepRow.status,
            seen: Number(seenCount.count),
            masteryEvents: Number(masteryEventCount.count)
          })
        )
        if (stepRow.status !== 'passed' || Number(seenCount.count) < 1 || Number(masteryEventCount.count) < 1) {
          fail('marking a lesson as seen did not persist')
          return
        }
        await capture('cairn-smoke-lesson-seen.png')

        if (!(await clickTestId('lesson-continue'))) {
          fail('next lesson button after seen was not found')
          return
        }

        const secondLessonReady = await waitFor(
          `document.querySelectorAll('[data-testid="lesson-message"][data-role="assistant"]').length >= 1`,
          30_000
        )
        if (!secondLessonReady) {
          fail('the second lesson did not start')
          return
        }

        if (!(await clickTestId('lesson-test'))) {
          fail('optional check button not found')
          return
        }

        const answerReady = await waitFor(
          `document.querySelector('[data-testid="lesson-answer"]') !== null`
        )
        if (!answerReady) {
          fail('optional check answer box did not render')
          return
        }

        const typedAnswer = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="lesson-answer"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(
              input,
              'The main forces are team size, consistency needs, and deployment maturity. I would keep a modular monolith and extract one service only when a real scaling or failure-isolation force appears.'
            )
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedAnswer) {
          fail('could not type the optional check answer')
          return
        }

        if (!(await clickTestId('lesson-submit-test'))) {
          fail('optional check submit button not found')
          return
        }

        const resultReady = await waitFor(
          `document.querySelector('[data-testid="lesson-result"]') !== null`
        )
        if (!resultReady) {
          fail('optional check result did not render')
          return
        }

        const provenCount = getDb()
          .prepare("SELECT COUNT(*) AS count FROM nodes WHERE mastery_state = 'proven'")
          .get() as { count: number }
        const lessonEvidence = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE kind = 'lesson' AND result = 'pass'")
          .get() as { count: number }
        console.log(
          'checked lesson:',
          JSON.stringify({
            proven: Number(provenCount.count),
            lessonPass: Number(lessonEvidence.count)
          })
        )
        if (Number(provenCount.count) < 1 || Number(lessonEvidence.count) < 1) {
          fail('the optional check did not record proven mastery and evidence')
          return
        }
        await capture('cairn-smoke-lesson-proven.png')

        if (!(await clickButton('Home'))) {
          fail('home navigation after the lesson was not found')
          return
        }
        const homeAfterLesson = await waitFor(
          `document.querySelector('[data-testid="start-next-gap"]') !== null`
        )
        if (!homeAfterLesson) {
          fail('the goal map did not return after the lesson')
          return
        }

        const areaProgress = getDb()
          .prepare(
            "SELECT COUNT(*) AS count FROM goal_areas WHERE current_level <> 'none'"
          )
          .get() as { count: number }
        console.log('area progress:', JSON.stringify({ advanced: Number(areaProgress.count) }))
        if (Number(areaProgress.count) < 1) {
          fail('lesson completion did not advance an area level')
          return
        }
        await capture('cairn-smoke-goal-home-after.png')

        if (!(await clickButton('Knowledge'))) {
          fail('knowledge navigation after the lesson was not found')
          return
        }
        const knowledgeReady = await waitFor(
          `document.querySelectorAll('[data-testid="knowledge-row"]').length >= 3`
        )
        if (!knowledgeReady) {
          fail('knowledge rows did not render after the lesson')
          return
        }

        const knowledgeText = await evaluate<string>('document.body.textContent ?? ""')
        if (!knowledgeText.includes('Proven') || !knowledgeText.includes('Seen')) {
          fail('knowledge rows did not show mastery states')
          return
        }
        await capture('cairn-smoke-knowledge.png')

        if (!(await clickButton('Home'))) {
          fail('home navigation before the second goal was not found')
          return
        }
        const homeForSecondGoal = await waitFor(
          `document.querySelector('[data-testid="home-new-goal"]') !== null`
        )
        if (!homeForSecondGoal) {
          fail('home did not render before the second goal')
          return
        }

        if (!(await clickTestId('home-new-goal'))) {
          fail('new goal button not found')
          return
        }
        const secondGoalForm = await waitFor(
          `document.querySelector('[data-testid="goal-input"]') !== null`
        )
        if (!secondGoalForm) {
          fail('second goal form did not render')
          return
        }

        const typedSecondGoal = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="goal-input"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'Learn cryptography necessary for web development')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedSecondGoal) {
          fail('second goal input not found')
          return
        }

        if (!(await clickTestId('goal-questions'))) {
          fail('second goal generate questions button not found')
          return
        }
        const cryptoQuestions = await waitFor(
          `document.querySelectorAll('[data-testid="goal-question"]').length >= 3`
        )
        if (!cryptoQuestions) {
          fail('the second goal questions did not render')
          return
        }

        const answeredCrypto = await evaluate<boolean>(
          `(() => {
            const questions = [...document.querySelectorAll('[data-testid="goal-question"]')]
            for (const question of questions) {
              const selected = question.querySelector('[aria-pressed="true"]')
              if (selected) continue
              const first = question.querySelector('[data-testid="goal-option"]')
              if (first instanceof HTMLElement) first.click()
            }
            return questions.length >= 3
          })()`
        )
        if (!answeredCrypto) {
          fail('could not answer the second goal questions')
          return
        }

        const cryptoAnswersEnabled = await waitFor(
          `(() => {
            const button = document.querySelector('[data-testid="goal-build"]')
            return button instanceof HTMLButtonElement && !button.disabled
          })()`
        )
        if (!cryptoAnswersEnabled) {
          fail('the second goal build button did not become enabled')
          return
        }

        if (!(await clickTestId('goal-build'))) {
          fail('second goal build map button not found')
          return
        }
        const cryptoMapReady = await waitFor(
          `document.querySelectorAll('[data-testid="goal-draft-area"]').length >= 3`
        )
        if (!cryptoMapReady) {
          fail('the second goal map did not render')
          return
        }

        if (!(await clickTestId('goal-save'))) {
          fail('second goal save button not found')
          return
        }
        const twoGoalsReady = await waitFor(
          `document.querySelectorAll('[data-testid="goal-switch"]').length >= 2`
        )
        if (!twoGoalsReady) {
          fail('the goal switcher did not show both goals')
          return
        }

        const activeGoalCount = getDb()
          .prepare("SELECT COUNT(*) AS count FROM goals WHERE status = 'active'")
          .get() as { count: number }
        if (Number(activeGoalCount.count) < 2) {
          fail('creating a second goal did not keep both goals active')
          return
        }
        await capture('cairn-smoke-goals.png')

        const switched = await evaluate<boolean>(
          `(() => {
            const chips = [...document.querySelectorAll('[data-testid="goal-switch"]')]
            const target = chips.find((chip) =>
              chip.textContent?.includes('Senior web developer')
            )
            if (!(target instanceof HTMLElement)) return false
            target.click()
            return true
          })()`
        )
        if (!switched) {
          fail('could not switch back to the first goal')
          return
        }

        const switchedReady = await waitFor(
          `document.querySelector('h1')?.textContent?.includes('Senior web developer') ?? false`
        )
        if (!switchedReady) {
          fail('the first goal did not become selected after switching')
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-goals-switched.png')

        if (!(await clickButton('Ask'))) {
          fail('ask navigation button not found')
          return
        }
        const askReady = await waitFor(
          `document.querySelector('[data-testid="ask-input"]') !== null`
        )
        if (!askReady) {
          fail('quick ask did not render')
          return
        }

        const typedQuestion = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="ask-input"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'What is a monad?')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedQuestion) {
          fail('could not type the quick ask question')
          return
        }

        if (!(await clickTestId('ask-send'))) {
          fail('quick ask send button not found')
          return
        }
        const askAnswerReady = await waitFor(
          `document.querySelector('[data-testid="ask-message"][data-role="assistant"]') !== null`,
          30_000
        )
        if (!askAnswerReady) {
          fail('quick ask did not answer')
          return
        }
        const askSources = await waitFor(
          `document.querySelector('[data-testid="sources-list"]') !== null`
        )
        if (!askSources) {
          fail('quick ask did not show sources')
          return
        }
        await capture('cairn-smoke-ask-sources.png')

        if (consoleErrors.length > 0) {
          console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 5)))
          fail('the renderer logged console errors')
          return
        }

        console.log('window smoke passed')
        app.quit()
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error))
      }
    })()
  })
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  void app.whenReady().then(async () => {
    try {
      openDatabase()
      ensurePrompts()
      clearExpiredSearchCache(getDb())
      registerIpc()
    } catch (error) {
      dialog.showErrorBox(
        'Cairn could not start',
        error instanceof Error ? error.message : String(error)
      )
      app.quit()
      return
    }

    if (isDoctor) {
      await runDoctor()
      return
    }

    const window = createWindow()
    if (isWindowSmoke) void runWindowSmoke(window)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => closeDatabase())
}

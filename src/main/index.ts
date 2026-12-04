import { app, BrowserWindow, dialog, shell } from 'electron'
import { mkdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { registerIpc } from './ipc'
import { ensurePrompts } from './prompts'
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

  const waitFor = async (expression: string, timeoutMs = 20_000): Promise<boolean> => {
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

  const clickHome = (): Promise<boolean> =>
    evaluate<boolean>(
      `(() => {
        const button = document.querySelector('[data-testid="nav-home"]')
        if (!(button instanceof HTMLElement)) return false
        button.click()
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

        await new Promise((resolve) => setTimeout(resolve, 600))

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

        await capture('cairn-smoke.png')

        if (!(await clickButton('Settings'))) {
          fail('settings navigation button not found')
          return
        }

        const settingsReady = await waitFor(
          "document.querySelector('h1')?.textContent === 'Settings' && document.querySelectorAll('section').length >= 4"
        )
        if (!settingsReady) {
          fail('settings screen did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 500))
        const settingsState = await evaluate<{ heading: string; sections: number }>(
          `({
            heading: document.querySelector('h1')?.textContent ?? '',
            sections: document.querySelectorAll('section').length
          })`
        )
        console.log('settings:', JSON.stringify(settingsState))
        await capture('cairn-smoke-settings.png')

        await evaluate<boolean>(
          `(() => {
            const main = document.querySelector('main')
            if (!(main instanceof HTMLElement)) return false
            main.scrollTop = main.scrollHeight
            return true
          })()`
        )
        await new Promise((resolve) => setTimeout(resolve, 400))
        await capture('cairn-smoke-settings-data.png')

        if (!isMockFlow) {
          app.quit()
          return
        }

        if (!(await clickButton('Home'))) {
          fail('home navigation button not found')
          return
        }

        const homeReady = await waitFor(
          "document.querySelector('h1')?.textContent === 'What do you want to learn?'"
        )
        if (!homeReady) {
          fail('home screen did not render')
          return
        }

        const typed = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('input')
            if (!(input instanceof HTMLInputElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'The Dhu al-Qarnayn debate')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typed) {
          fail('topic input not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Start'))) {
          fail('start button not found')
          return
        }

        const intakeReady = await waitFor(
          `document.querySelectorAll('[data-testid="intake-question"]').length === 3`
        )
        if (!intakeReady) {
          fail('intake screen did not render')
          return
        }

        const editedIntake = await evaluate<boolean>(
          `(() => {
            const assumption = document.querySelector('[data-testid="intake-assumption"]')
            if (!(assumption instanceof HTMLTextAreaElement)) return false
            const textareaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!textareaSetter) return false
            textareaSetter.call(
              assumption,
              'Assuming the learner wants a working explanation they can teach to someone else.'
            )
            assumption.dispatchEvent(new Event('input', { bubbles: true }))

            const destination = document.querySelector('[data-testid="custom-destination"]')
            if (!(destination instanceof HTMLInputElement)) return false
            const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
            if (!inputSetter) return false
            inputSetter.call(destination, 'Explain the argument well enough to teach a short seminar')
            destination.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!editedIntake) {
          fail('could not edit the assumption and custom destination')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 400))
        await capture('cairn-smoke-intake.png')

        const answered = await evaluate<boolean>(
          `(() => {
            const questions = document.querySelectorAll('[data-testid="intake-question"]')
            if (questions.length !== 3) return false
            for (const question of questions) {
              const option = question.querySelector('[data-testid="question-option"]')
              if (option instanceof HTMLElement) option.click()
            }
            return true
          })()`
        )
        if (!answered) {
          fail('could not answer the intake questions')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 200))

        const buildBlocked = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="build-plan"]')
            return button instanceof HTMLButtonElement && button.disabled
          })()`
        )
        if (!buildBlocked) {
          fail('build plan was enabled before the assumption was confirmed')
          return
        }

        const confirmedAssumption = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="assumption-confirm"]')
            if (!(input instanceof HTMLInputElement)) return false
            input.click()
            return true
          })()`
        )
        if (!confirmedAssumption) {
          fail('assumption confirmation was not found')
          return
        }

        const buildReady = await waitFor(
          `(() => {
            const button = document.querySelector('[data-testid="build-plan"]')
            return button instanceof HTMLButtonElement && !button.disabled
          })()`
        )
        if (!buildReady) {
          fail('build plan button did not become enabled')
          return
        }

        if (!(await clickButton('Build my plan'))) {
          fail('build plan button not found')
          return
        }

        const planReady = await waitFor(
          `document.querySelectorAll('[data-testid="plan-step"]').length > 0`
        )
        if (!planReady) {
          fail('plan screen did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 400))
        const planState = await evaluate<{
          steps: number
          heading: string
          assumption: string
          body: string
        }>(
          `({
            steps: document.querySelectorAll('[data-testid="plan-step"]').length,
            heading: document.querySelector('h1')?.textContent ?? '',
            assumption: document.querySelector('[data-testid="plan-assumption"]')?.textContent ?? '',
            body: document.body.textContent ?? ''
          })`
        )
        console.log(
          'plan:',
          JSON.stringify({
            steps: planState.steps,
            heading: planState.heading,
            assumption: planState.assumption.slice(0, 100)
          })
        )
        await capture('cairn-smoke-plan.png')

        if (planState.steps < 4) {
          fail('plan has too few steps')
          return
        }

        if (!planState.assumption.includes('working explanation they can teach')) {
          fail('the edited assumption did not reach the plan')
          return
        }

        if (!planState.body.includes('Explain the argument well enough to teach a short seminar')) {
          fail('the custom destination did not reach the plan')
          return
        }

        if (!(await clickButton('Save and start'))) {
          fail('save plan button not found')
          return
        }

        const saved = await waitFor(
          `document.querySelector('[data-testid="saved-plan"]') !== null`
        )
        if (!saved) {
          fail('plan did not save')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-saved.png')

        if (!(await clickButton('Go to Learn'))) {
          fail('go to learn button not found')
          return
        }

        const lessonStarted = await waitFor(
          `document.querySelectorAll('[data-testid="lesson-message"][data-role="assistant"]').length >= 1`
        )
        if (!lessonStarted) {
          fail('the tutor did not start the lesson')
          return
        }

        const inputReady = await waitFor(
          `(() => {
            const input = document.querySelector('[data-testid="lesson-input"]')
            return input instanceof HTMLTextAreaElement && !input.disabled
          })()`
        )
        if (!inputReady) {
          fail('lesson input did not become ready')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-learn.png')

        const typedMessage = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="lesson-input"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'Can you give me one concrete example?')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedMessage) {
          fail('lesson input not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Send'))) {
          fail('send button not found')
          return
        }

        const replyReady = await waitFor(
          `document.querySelectorAll('[data-testid="lesson-message"][data-role="assistant"]').length >= 2`
        )
        if (!replyReady) {
          fail('the tutor did not reply')
          return
        }

        const replyDone = await waitFor(
          `(() => {
            const input = document.querySelector('[data-testid="lesson-input"]')
            return input instanceof HTMLTextAreaElement && !input.disabled
          })()`
        )
        if (!replyDone) {
          fail('lesson input did not unlock after the reply')
          return
        }

        if (!(await clickButton('Test me'))) {
          fail('test button not found')
          return
        }

        const testReady = await waitFor(
          `document.querySelector('[data-testid="lesson-answer"]') !== null`
        )
        if (!testReady) {
          fail('the test card did not open')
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
              'The central question is whether the figure in the passage is Alexander. The passage names no one, dates nothing, and never explains the two horns, so every identification is an inference. The strongest argument is the Syriac legend; the weakest point is the contested dating.'
            )
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedAnswer) {
          fail('test answer input not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Submit answer'))) {
          fail('submit test button not found')
          return
        }

        const resultReady = await waitFor(
          `document.querySelector('[data-testid="lesson-result"]') !== null`
        )
        if (!resultReady) {
          fail('the grade result did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 400))
        await capture('cairn-smoke-result.png')

        const resultText = await evaluate<string>(
          `document.querySelector('[data-testid="lesson-result"]')?.textContent ?? ''`
        )
        const evidence = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE kind = 'lesson'")
          .get() as { count: number }
        const stepRow = getDb()
          .prepare('SELECT status FROM steps ORDER BY position ASC LIMIT 1')
          .get() as { status: string }

        console.log(
          'lesson:',
          JSON.stringify({
            evidence: Number(evidence.count),
            stepStatus: stepRow.status,
            result: resultText.slice(0, 80)
          })
        )

        if (Number(evidence.count) < 1 || stepRow.status !== 'passed') {
          fail('the lesson did not record a passing evidence row')
          return
        }

        const ratedFive = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="rating-5"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!ratedFive) {
          fail('the session rating buttons were not found')
          return
        }

        const typedRatingNote = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="rating-note"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(
              input,
              'Better than a plain chat because it tested me instead of just answering.'
            )
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedRatingNote) {
          fail('the session rating note was not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Save rating'))) {
          fail('the session rating save button was not found')
          return
        }

        const ratingSaved = await waitFor(
          `document.querySelector('[data-testid="rating-saved"]') !== null`
        )
        if (!ratingSaved) {
          fail('the session rating did not save')
          return
        }

        const capability = getDb()
          .prepare('SELECT capability_id FROM steps ORDER BY position ASC LIMIT 1')
          .get() as { capability_id: string }
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

        getDb()
          .prepare('UPDATE nodes SET next_review_at = ? WHERE id = ?')
          .run(yesterday, capability.capability_id)

        const reviewNavigation = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="nav-review"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!reviewNavigation) {
          fail('review navigation button not found')
          return
        }

        const reviewReady = await waitFor(
          `document.querySelectorAll('[data-testid="review-item"]').length >= 1`
        )
        if (!reviewReady) {
          fail('the review queue did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-review-queue.png')

        const startedReview = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="review-start"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!startedReview) {
          fail('review start button not found')
          return
        }

        const reviewCard = await waitFor(
          `document.querySelector('[data-testid="review-answer"]') !== null`
        )
        if (!reviewCard) {
          fail('the review card did not open')
          return
        }

        const typedReview = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="review-answer"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(
              input,
              'The passage names no one and dates nothing, so the identification is an inference. The Syriac legend is the strongest evidence, but its dating is contested, which is the weakest point.'
            )
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!typedReview) {
          fail('review answer input not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Submit answer'))) {
          fail('review submit button not found')
          return
        }

        const reviewResult = await waitFor(
          `document.querySelector('[data-testid="review-result"]') !== null`
        )
        if (!reviewResult) {
          fail('the review result did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-review-result.png')

        const reviewEvidence = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE kind = 'review'")
          .get() as { count: number }
        const scheduled = getDb()
          .prepare('SELECT interval_days, ease FROM nodes WHERE id = ?')
          .get(capability.capability_id) as { interval_days: number; ease: number }

        console.log(
          'review:',
          JSON.stringify({
            evidence: Number(reviewEvidence.count),
            intervalDays: Number(scheduled.interval_days),
            ease: Number(scheduled.ease)
          })
        )

        if (Number(reviewEvidence.count) < 1 || Number(scheduled.interval_days) !== 3) {
          fail('the review did not reschedule correctly')
          return
        }

        const knowledgeNavigation = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="nav-knowledge"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!knowledgeNavigation) {
          fail('knowledge navigation button not found')
          return
        }

        const knowledgeReady = await waitFor(
          `document.querySelectorAll('[data-testid="knowledge-row"]').length >= 5`
        )
        if (!knowledgeReady) {
          fail('the knowledge list did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 400))
        await capture('cairn-smoke-knowledge-list.png')

        const openedAdd = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="knowledge-add"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!openedAdd) {
          fail('add capability button not found')
          return
        }

        const addModalReady = await waitFor(
          `document.querySelector('[data-testid="add-node-modal"]') !== null`
        )
        if (!addModalReady) {
          fail('the add capability modal did not open')
          return
        }

        const addModalMounted = await evaluate<boolean>(
          `(() => {
            const modal = document.querySelector('[data-testid="add-node-modal"]')
            if (!(modal instanceof HTMLElement)) return false
            const overlay = modal.parentElement
            if (!(overlay instanceof HTMLElement)) return false
            const overlayRect = overlay.getBoundingClientRect()
            const modalRect = modal.getBoundingClientRect()
            return (
              Math.abs(overlayRect.width - window.innerWidth) <= 1 &&
              Math.abs(overlayRect.height - window.innerHeight) <= 1 &&
              modalRect.width >= 500
            )
          })()`
        )
        if (!addModalMounted) {
          fail('the add capability modal is not covering the full window')
          return
        }

        await capture('cairn-smoke-add-capability.png')

        if (!(await clickButton('Cancel'))) {
          fail('the add capability modal cancel button was not found')
          return
        }

        const addModalClosed = await waitFor(
          `document.querySelector('[data-testid="add-node-modal"]') === null`
        )
        if (!addModalClosed) {
          fail('the add capability modal did not close')
          return
        }

        const openedKnowledge = await evaluate<boolean>(
          `(() => {
            const row = document.querySelector('[data-testid="knowledge-row"]')
            if (!(row instanceof HTMLElement)) return false
            row.click()
            return true
          })()`
        )
        if (!openedKnowledge) {
          fail('could not open a knowledge row')
          return
        }

        const detailReady = await waitFor(
          `document.querySelector('[data-testid="knowledge-detail"]') !== null`
        )
        if (!detailReady) {
          fail('the knowledge detail drawer did not open')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-knowledge-detail.png')

        const relabeled = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="knowledge-label"]')
            if (!(input instanceof HTMLInputElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(input, 'Can define the core vocabulary clearly')
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!relabeled) {
          fail('knowledge label input not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Save'))) {
          fail('knowledge label save button not found')
          return
        }

        const labelSaved = await waitFor(
          `(() => {
            const input = document.querySelector('[data-testid="knowledge-label"]')
            return input instanceof HTMLInputElement && input.value === 'Can define the core vocabulary clearly'
          })()`
        )
        if (!labelSaved) {
          fail('the knowledge label did not save')
          return
        }

        const marked = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="mark-known"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!marked) {
          fail('mark-known button not found')
          return
        }

        const evidenceShown = await waitFor(
          `document.querySelectorAll('[data-testid="evidence-item"]').length >= 1`
        )
        if (!evidenceShown) {
          fail('the manual mark did not appear in the evidence timeline')
          return
        }

        const closedDetail = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[aria-label="Close capability details"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!closedDetail) {
          fail('could not close the knowledge detail drawer')
          return
        }

        if (!(await clickButton('Graph'))) {
          fail('graph view button not found')
          return
        }

        const graphReady = await waitFor(
          `document.querySelector('[data-testid="graph-canvas"]') !== null`
        )
        if (!graphReady) {
          fail('the knowledge graph did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 900))
        await capture('cairn-smoke-knowledge-graph.png')

        const nodeCount = getDb()
          .prepare('SELECT COUNT(*) AS count FROM nodes WHERE archived_at IS NULL')
          .get() as { count: number }
        const edgeCount = getDb()
          .prepare('SELECT COUNT(*) AS count FROM edges')
          .get() as { count: number }
        const selfReport = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE kind = 'self-report'")
          .get() as { count: number }

        console.log(
          'knowledge:',
          JSON.stringify({
            nodes: Number(nodeCount.count),
            edges: Number(edgeCount.count),
            selfReport: Number(selfReport.count)
          })
        )

        if (
          Number(nodeCount.count) !== 5 ||
          Number(edgeCount.count) < 4 ||
          Number(selfReport.count) < 1
        ) {
          fail('the knowledge page did not persist its edits')
          return
        }

        const homeNavigation = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="nav-home"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!homeNavigation) {
          fail('home navigation button not found')
          return
        }

        const homeTopics = await waitFor(
          `document.querySelectorAll('[data-testid="home-topic"]').length >= 1`
        )
        if (!homeTopics) {
          fail('the home topic list did not render')
          return
        }

        const openedTopic = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="home-topic"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!openedTopic) {
          fail('could not reopen the topic')
          return
        }

        const placementButton = await waitFor(
          `document.querySelector('[data-testid="placement-start"]') !== null`
        )
        if (!placementButton) {
          fail('placement button did not render')
          return
        }

        const startedPlacement = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="placement-start"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!startedPlacement) {
          fail('could not start the placement')
          return
        }

        for (let question = 0; question < 8; question += 1) {
          const done = await evaluate<boolean>(
            `document.querySelector('[data-testid="placement-summary"]') !== null`
          )
          if (done) break

          const ready = await waitFor(
            `(() => {
              const input = document.querySelector('[data-testid="placement-answer"]')
              return input instanceof HTMLTextAreaElement && !input.disabled
            })()`
          )
          if (!ready) {
            fail('the placement answer did not become ready')
            return
          }

          const typed = await evaluate<boolean>(
            `(() => {
              const input = document.querySelector('[data-testid="placement-answer"]')
              if (!(input instanceof HTMLTextAreaElement)) return false
              const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
              if (!setter) return false
              setter.call(
                input,
                'The passage names no one and dates nothing, so every identification is an inference. The strongest evidence is the Syriac legend, but its dating is contested, which is the weakest point.'
              )
              input.dispatchEvent(new Event('input', { bubbles: true }))
              return true
            })()`
          )
          if (!typed) {
            fail('the placement answer input was not found')
            return
          }

          await new Promise((resolve) => setTimeout(resolve, 150))
          if (!(await clickButton('Submit answer'))) {
            fail('the placement submit button was not found')
            return
          }

          await new Promise((resolve) => setTimeout(resolve, 700))
        }

        const placementSummary = await waitFor(
          `document.querySelector('[data-testid="placement-summary"]') !== null`
        )
        if (!placementSummary) {
          fail('the placement did not finish')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-placement.png')

        const placementEvidence = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE kind = 'placement'")
          .get() as { count: number }
        const passedSteps = getDb()
          .prepare("SELECT COUNT(*) AS count FROM steps WHERE status = 'passed'")
          .get() as { count: number }
        const summaryText = await evaluate<string>(
          `document.querySelector('[data-testid="placement-summary"]')?.textContent ?? ''`
        )

        console.log(
          'placement:',
          JSON.stringify({
            evidence: Number(placementEvidence.count),
            passedSteps: Number(passedSteps.count),
            summary: summaryText.slice(0, 100)
          })
        )

        if (Number(placementEvidence.count) < 3 || Number(passedSteps.count) < 4) {
          fail('the placement did not persist its evidence or step changes')
          return
        }

        if (!(await clickButton('Back to the lesson'))) {
          fail('the placement done button was not found')
          return
        }

        const workspaceRefreshed = await waitFor(
          `document.body.innerText.includes('4 of 5 steps passed')`
        )
        if (!workspaceRefreshed) {
          fail('the lesson workspace did not refresh after placement')
          return
        }

        if (!(await clickHome())) {
          fail('home navigation button not found after placement')
          return
        }

        const suggestionsReady = await waitFor(
          `document.querySelectorAll('[data-testid="suggestion-card"]').length >= 1`
        )
        if (!suggestionsReady) {
          fail('the recommendation strip did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-recommendations.png')

        const recommendationCount = await evaluate<number>(
          `document.querySelectorAll('[data-testid="suggestion-card"]').length`
        )
        const firstRecommendation = await evaluate<string>(
          `document.querySelector('[data-testid="suggestion-card"]')?.textContent ?? ''`
        )

        const refreshed = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="suggestions-refresh"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!refreshed) {
          fail('suggestions refresh button not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 900))

        console.log(
          'recommendations:',
          JSON.stringify({
            count: recommendationCount,
            first: firstRecommendation.slice(0, 140)
          })
        )

        if (recommendationCount < 1) {
          fail('no recommendations were rendered')
          return
        }

        const openedSuggestion = await evaluate<boolean>(
          `(() => {
            const card = document.querySelector('[data-testid="suggestion-card"]')
            if (!(card instanceof HTMLElement)) return false
            card.click()
            return true
          })()`
        )
        if (!openedSuggestion) {
          fail('could not open a recommendation')
          return
        }

        const lessonReopened = await waitFor(
          `document.querySelector('[data-testid="placement-start"]') !== null`
        )
        if (!lessonReopened) {
          fail('the recommendation did not open the topic')
          return
        }

        const progressNavigation = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="nav-progress"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!progressNavigation) {
          fail('progress navigation button not found')
          return
        }

        const progressReady = await waitFor(
          `document.querySelector('[data-testid="progress-summary"]') !== null`
        )
        if (!progressReady) {
          fail('the progress screen did not render')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 300))
        await capture('cairn-smoke-progress.png')

        const progressText = await evaluate<string>(
          `document.querySelector('[data-testid="progress-summary"]')?.textContent ?? ''`
        )
        const ratedCount = getDb()
          .prepare('SELECT COUNT(*) AS count FROM metrics WHERE rating IS NOT NULL')
          .get() as { count: number }
        const latestRating = getDb()
          .prepare(
            'SELECT rating, rating_note FROM metrics WHERE rating IS NOT NULL ORDER BY id DESC LIMIT 1'
          )
          .get() as { rating: number; rating_note: string | null } | undefined

        console.log(
          'progress:',
          JSON.stringify({
            rated: Number(ratedCount.count),
            rating: latestRating?.rating ?? null,
            note: latestRating?.rating_note?.slice(0, 60) ?? null,
            text: progressText.slice(0, 120)
          })
        )

        if (Number(ratedCount.count) < 1 || Number(latestRating?.rating) !== 5) {
          fail('the session rating did not reach the progress screen')
          return
        }

        const askNavigation = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="nav-ask"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!askNavigation) {
          fail('ask navigation button not found')
          return
        }

        const askReady = await waitFor(
          `document.querySelector('[data-testid="ask-input"]') !== null`
        )
        if (!askReady) {
          fail('the quick ask screen did not render')
          return
        }

        const asked = await evaluate<boolean>(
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
        if (!asked) {
          fail('the quick ask input was not available')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 150))
        if (!(await clickButton('Send'))) {
          fail('the quick ask send button was not found')
          return
        }

        const askAnswered = await waitFor(
          `document.querySelector('[data-testid="ask-message"][data-role="assistant"]') !== null`
        )
        if (!askAnswered) {
          fail('the quick ask answer did not arrive')
          return
        }

        const askCaptured = await waitFor(
          `document.querySelector('[data-testid="ask-added"]') !== null`
        )
        if (!askCaptured) {
          fail('the quick ask answer was not added to the knowledge graph')
          return
        }

        const quickNode = getDb()
          .prepare("SELECT id, label FROM nodes WHERE label = 'Can explain the quick-asked topic'")
          .get() as { id: string; label: string } | undefined
        const quickEvidence = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE note LIKE 'Quick ask:%'")
          .get() as { count: number }

        console.log(
          'quick ask:',
          JSON.stringify({
            node: quickNode?.id ?? null,
            evidence: Number(quickEvidence.count)
          })
        )

        if (!quickNode || Number(quickEvidence.count) < 1) {
          fail('the quick ask topic was not persisted')
          return
        }

        await capture('cairn-smoke-ask.png')

        const profileNavigation = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="nav-profile"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!profileNavigation) {
          fail('profile navigation button not found')
          return
        }

        const profileReady = await waitFor(
          `document.querySelector('[data-testid="profile-input"]') !== null`
        )
        if (!profileReady) {
          fail('the profile interview did not render')
          return
        }

        const askProfile = async (answer: string, assistantCount: number): Promise<boolean> => {
          const typedAnswer = await evaluate<boolean>(
            `(() => {
              const input = document.querySelector('[data-testid="profile-input"]')
              if (!(input instanceof HTMLTextAreaElement)) return false
              const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
              if (!setter) return false
              setter.call(input, ${JSON.stringify(answer)})
              input.dispatchEvent(new Event('input', { bubbles: true }))
              return true
            })()`
          )
          if (!typedAnswer) return false

          await new Promise((resolve) => setTimeout(resolve, 100))
          const sent = await evaluate<boolean>(
            `(() => {
              const button = document.querySelector('[data-testid="profile-send"]')
              if (!(button instanceof HTMLButtonElement)) return false
              button.click()
              return true
            })()`
          )
          if (!sent) return false

          return waitFor(
            `document.querySelectorAll('[data-testid="profile-assistant"]').length >= ${assistantCount}`
          )
        }

        if (
          !(await askProfile(
            'I am a software engineer. I work mostly in TypeScript and React on web applications, and I want to get better at systems design.',
            2
          ))
        ) {
          fail('the profile interview did not answer the first message')
          return
        }

        if (
          !(await askProfile(
            'I use TypeScript every day. I still copy most tsconfig settings, generics confuse me, and I have not owned multi-tenant schema decisions.',
            3
          ))
        ) {
          fail('the profile interview did not answer the second message')
          return
        }

        const buildMapReady = await waitFor(
          `(() => {
            const button = document.querySelector('[data-testid="profile-build"]')
            return button instanceof HTMLButtonElement && !button.disabled
          })()`
        )
        if (!buildMapReady) {
          fail('build map never became available')
          return
        }

        const builtMap = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="profile-build"]')
            if (!(button instanceof HTMLButtonElement)) return false
            button.click()
            return true
          })()`
        )
        if (!builtMap) {
          fail('could not build the profile map')
          return
        }

        const mapPreview = await waitFor(
          `document.querySelector('[data-testid="profile-apply"]') !== null`
        )
        if (!mapPreview) {
          fail('the profile map preview did not render')
          return
        }

        const previewText = await evaluate<string>(`document.body.textContent ?? ''`)
        if (
          !previewText.includes('Software engineer') ||
          !previewText.includes('Can explain how TypeScript narrows a union type')
        ) {
          fail('the profile preview is missing interview facts')
          return
        }

        await capture('cairn-smoke-profile-preview.png')

        const appliedMap = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="profile-apply"]')
            if (!(button instanceof HTMLButtonElement)) return false
            button.click()
            return true
          })()`
        )
        if (!appliedMap) {
          fail('could not save the profile map')
          return
        }

        const verificationReady = await waitFor(
          `document.querySelector('[data-testid="profile-verify-answer"]') !== null`
        )
        if (!verificationReady) {
          fail('automatic profile verification did not start')
          return
        }

        await capture('cairn-smoke-profile-verify.png')

        const answeredVerification = await evaluate<boolean>(
          `(() => {
            const input = document.querySelector('[data-testid="profile-verify-answer"]')
            if (!(input instanceof HTMLTextAreaElement)) return false
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
            if (!setter) return false
            setter.call(
              input,
              'A union type narrows when the compiler can prove which member is present, usually through a typeof check, an equality check, or a discriminant property on the object.'
            )
            input.dispatchEvent(new Event('input', { bubbles: true }))
            return true
          })()`
        )
        if (!answeredVerification) {
          fail('could not answer a profile verification question')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 100))
        const submittedVerification = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="profile-verify-submit"]')
            if (!(button instanceof HTMLButtonElement)) return false
            button.click()
            return true
          })()`
        )
        if (!submittedVerification) {
          fail('could not submit the profile verification')
          return
        }

        const verificationResult = await waitFor(
          `document.querySelector('[data-testid="profile-verify-result"]') !== null`
        )
        if (!verificationResult) {
          fail('the profile verification did not return a result')
          return
        }

        if (!(await clickButton('Skip remaining'))) {
          fail('could not skip the remaining profile checks')
          return
        }

        const profileDone = await waitFor(
          `document.querySelector('[data-testid="profile-done"]') !== null`
        )
        if (!profileDone) {
          fail('the profile summary did not render')
          return
        }

        const profileRow = getDb()
          .prepare('SELECT background, goals FROM profile WHERE id = 1')
          .get() as { background: string; goals: string } | undefined
        const profileNodes = getDb()
          .prepare(
            "SELECT COUNT(*) AS count FROM nodes WHERE topic_slug IN ('typescript', 'systems-design')"
          )
          .get() as { count: number }
        const interviewEvidence = getDb()
          .prepare("SELECT COUNT(*) AS count FROM evidence WHERE note LIKE 'Background interview:%'")
          .get() as { count: number }
        const verificationEvidence = getDb()
          .prepare(
            "SELECT COUNT(*) AS count FROM evidence WHERE note LIKE 'Background verification:%'"
          )
          .get() as { count: number }

        console.log(
          'profile:',
          JSON.stringify({
            background: profileRow ? JSON.parse(profileRow.background).length : 0,
            goals: profileRow ? JSON.parse(profileRow.goals).length : 0,
            nodes: Number(profileNodes.count),
            claims: Number(interviewEvidence.count),
            checks: Number(verificationEvidence.count)
          })
        )

        if (
          !profileRow ||
          JSON.parse(profileRow.background).length < 3 ||
          JSON.parse(profileRow.goals).length < 2 ||
          Number(profileNodes.count) < 5 ||
          Number(interviewEvidence.count) < 5 ||
          Number(verificationEvidence.count) < 1
        ) {
          fail('the profile interview did not persist its map and verification')
          return
        }

        const doneText = await evaluate<string>(
          `document.querySelector('[data-testid="profile-done"]')?.textContent ?? ''`
        )
        if (!doneText.includes('Checks:')) {
          fail('the profile summary did not report the checks')
          return
        }

        await capture('cairn-smoke-profile-done.png')

        if (!(await clickButton('Back to profile'))) {
          fail('could not return to the profile summary')
          return
        }

        const checkCard = await waitFor(
          `document.querySelector('[data-testid="profile-check-claims"]') !== null`
        )
        if (!checkCard) {
          fail('the profile did not offer checks for claims without evidence')
          return
        }

        const startedChecks = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="profile-check-claims"]')
            if (!(button instanceof HTMLButtonElement)) return false
            button.click()
            return true
          })()`
        )
        if (!startedChecks) {
          fail('could not start checks for existing claims')
          return
        }

        const existingChecksReady = await waitFor(
          `document.querySelector('[data-testid="profile-verify-answer"]') !== null`
        )
        if (!existingChecksReady) {
          fail('existing claims did not start their automatic checks')
          return
        }

        if (!(await clickButton('Skip remaining'))) {
          fail('could not skip the existing-claim checks')
          return
        }

        const existingChecksDone = await waitFor(
          `document.querySelector('[data-testid="profile-done"]') !== null`
        )
        if (!existingChecksDone) {
          fail('the existing-claim checks did not finish')
          return
        }

        const openProfileKnowledge = await evaluate<boolean>(
          `(() => {
            const button = document.querySelector('[data-testid="profile-open-knowledge"]')
            if (!(button instanceof HTMLElement)) return false
            button.click()
            return true
          })()`
        )
        if (!openProfileKnowledge) {
          fail('could not open knowledge from the profile summary')
          return
        }

        const profileKnowledgeReady = await waitFor(
          `document.querySelectorAll('[data-testid="knowledge-row"]').length >= 11`
        )
        if (!profileKnowledgeReady) {
          fail('the profile capabilities did not reach the knowledge list')
          return
        }

        const profileKnowledgeText = await evaluate<string>(`document.body.textContent ?? ''`)
        if (
          !profileKnowledgeText.includes('TypeScript') ||
          !profileKnowledgeText.includes('Systems design')
        ) {
          fail('the profile areas did not get readable topic titles')
          return
        }

        await capture('cairn-smoke-profile-knowledge.png')

        if (consoleErrors.length > 0) {
          console.log('console errors:', JSON.stringify(consoleErrors.slice(0, 5)))
          fail('the renderer logged console errors')
          return
        }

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

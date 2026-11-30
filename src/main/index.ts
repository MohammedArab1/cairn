import { app, BrowserWindow, dialog, shell } from 'electron'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { registerIpc } from './ipc'
import { ensurePrompts } from './prompts'
import { closeDatabase, openDatabase } from './store/db'
import { runDoctor } from './doctor'

app.setName(app.isPackaged ? 'Cairn' : 'Cairn Dev')

const isDoctor = process.argv.includes('--doctor')
const isWindowSmoke = process.argv.includes('--smoke-window')
const isMockFlow = process.argv.includes('--mock-ai')
let mainWindow: BrowserWindow | null = null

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

        await new Promise((resolve) => setTimeout(resolve, 400))
        await capture('cairn-smoke-intake.png')

        const answered = await evaluate<boolean>(
          `(() => {
            const destination = document.querySelector('[data-testid="destination-option"]')
            if (destination instanceof HTMLElement) destination.click()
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
        const planState = await evaluate<{ steps: number; heading: string }>(
          `({
            steps: document.querySelectorAll('[data-testid="plan-step"]').length,
            heading: document.querySelector('h1')?.textContent ?? ''
          })`
        )
        console.log('plan:', JSON.stringify(planState))
        await capture('cairn-smoke-plan.png')

        if (planState.steps < 4) {
          fail('plan has too few steps')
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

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

  window.webContents.on('did-fail-load', (_event, code, description, url) => {
    fail(`${code} ${description} ${url}`)
  })
  window.webContents.on('preload-error', (_event, path, error) => {
    fail(`preload ${path}: ${error.message}`)
  })

  window.webContents.once('did-finish-load', () => {
    void (async () => {
      try {
        for (let attempt = 0; attempt < 25; attempt += 1) {
          const children = (await window.webContents.executeJavaScript(
            "document.getElementById('root')?.childElementCount ?? 0"
          )) as number
          if (children > 0) break
          await new Promise((resolve) => setTimeout(resolve, 100))
        }

        await new Promise((resolve) => setTimeout(resolve, 600))

        const result = (await window.webContents.executeJavaScript(
          `({
            rootChildren: document.getElementById('root')?.childElementCount ?? 0,
            bridge: typeof window.api,
            heading: document.querySelector('h1')?.textContent ?? ''
          })`
        )) as { rootChildren: number; bridge: string; heading: string }

        console.log('renderer:', JSON.stringify(result))

        if (result.rootChildren === 0 || result.bridge !== 'object') {
          fail('renderer did not mount or the preload bridge is missing')
          return
        }

        const homeImage = await window.webContents.capturePage()
        const homeShot = join(app.getPath('temp'), 'cairn-smoke.png')
        writeFileSync(homeShot, homeImage.toPNG())
        console.log('screenshot:', homeShot)

        const clicked = (await window.webContents.executeJavaScript(
          `(() => {
            const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Settings')
            if (!button) return false
            button.click()
            return true
          })()`
        )) as boolean

        if (!clicked) {
          fail('settings navigation button not found')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 1500))

        const settingsState = (await window.webContents.executeJavaScript(
          `({
            heading: document.querySelector('h1')?.textContent ?? '',
            sections: document.querySelectorAll('section').length
          })`
        )) as { heading: string; sections: number }

        console.log('settings:', JSON.stringify(settingsState))

        const settingsImage = await window.webContents.capturePage()
        const settingsShot = join(app.getPath('temp'), 'cairn-smoke-settings.png')
        writeFileSync(settingsShot, settingsImage.toPNG())
        console.log('screenshot:', settingsShot)

        if (settingsState.heading !== 'Settings' || settingsState.sections < 4) {
          fail('settings screen did not render')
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

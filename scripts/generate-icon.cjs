const { app, BrowserWindow } = require('electron')
const { mkdirSync, writeFileSync } = require('fs')
const { join } = require('path')

const svg = `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fcfbf8"/>
      <stop offset="1" stop-color="#f1ece2"/>
    </linearGradient>
    <linearGradient id="stone" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#14857c"/>
      <stop offset="1" stop-color="#0b5f59"/>
    </linearGradient>
    <filter id="cardShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="22" stdDeviation="26" flood-color="#1c1917" flood-opacity="0.18"/>
    </filter>
    <filter id="stoneShadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#1c1917" flood-opacity="0.16"/>
    </filter>
  </defs>

  <g filter="url(#cardShadow)">
    <rect x="80" y="80" width="864" height="864" rx="196" fill="url(#paper)"/>
    <rect x="82" y="82" width="860" height="860" rx="194" fill="none" stroke="#e6e0d4" stroke-width="4"/>
  </g>

  <circle cx="512" cy="560" r="250" fill="#e4f0ed" opacity="0.55"/>

  <g filter="url(#stoneShadow)">
    <rect x="250" y="650" width="524" height="164" rx="82" fill="url(#stone)"/>
    <rect x="320" y="508" width="384" height="146" rx="73" fill="url(#stone)"/>
    <rect x="392" y="374" width="240" height="138" rx="69" fill="url(#stone)"/>
  </g>

  <ellipse cx="400" cy="704" rx="52" ry="18" fill="#ffffff" opacity="0.14"/>
  <ellipse cx="446" cy="556" rx="38" ry="14" fill="#ffffff" opacity="0.12"/>
  <ellipse cx="480" cy="418" rx="26" ry="10" fill="#ffffff" opacity="0.10"/>
</svg>
`

const html = `<!doctype html>
<html>
  <head>
    <style>
      html, body { margin: 0; width: 1024px; height: 1024px; background: transparent; overflow: hidden; }
    </style>
  </head>
  <body>${svg}</body>
</html>`

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: false }
  })

  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await new Promise((resolve) => setTimeout(resolve, 600))

  const image = await window.webContents.capturePage({
    x: 0,
    y: 0,
    width: 1024,
    height: 1024
  })

  mkdirSync(join(process.cwd(), 'build'), { recursive: true })
  const path = join(process.cwd(), 'build', 'icon.png')
  writeFileSync(path, image.toPNG())
  console.log('wrote', path)

  app.quit()
})

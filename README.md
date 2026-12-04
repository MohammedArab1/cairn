# Cairn

A private tutor with memory. Desktop app for macOS and Windows.

The app asks a few calibration questions, builds a small plan of testable steps, teaches one step at a time, tests at the end of each step, records the result as evidence, and schedules reviews. Over time it builds a personal knowledge graph used to skip what you already know and suggest what comes next. A Profile interview seeds that graph from your background and automatically checks the strongest claims before treating them as evidence. A Quick Ask screen answers one-off questions without a plan or test, and files the territory into the graph as explored.

## Stack

- Electron 45 + electron-vite 6
- React 19 + TypeScript
- Tailwind CSS 4
- SQLite through Node's built-in `node:sqlite` (no native module)
- OpenCode Go as the default model provider (OpenAI-compatible)

## Development

```bash
npm install
npm run dev
```

Useful scripts:

| Script | What it does |
|---|---|
| `npm run dev` | Start the app with hot reload |
| `npm run build` | Typecheck and build main, preload, renderer |
| `npm run smoke` | Build, then run the main-process doctor and exit |
| `npm run smoke:flow` | Full mock-AI flow in a temporary data folder |
| `npm run pack:mac` | Build an unsigned `.app` in `dist/` |
| `npm run dist:mac` | Build an unsigned `.dmg` in `dist/` |
| `npm run dist:win` | Build a Windows `.exe` on Windows |
| `npm run make:icon` | Regenerate the app icon (macOS tools) |

## Data

Everything lives in the OS application-support folder:

```
<userData>/data/knowledge.db     SQLite database
<userData>/data/prompts/*.md     editable teaching rulebook
<userData>/exports/              JSON/CSV exports
```

The API key is stored with the OS keychain through Electron `safeStorage`, never in the database or settings.

## Provider

The default provider is OpenCode Go:

- Base URL `https://opencode.ai/inference/go/openai/v1`
- `Authorization: Bearer <key>`
- `User-Agent` identifies the app
- `x-opencode-session` is stable per conversation

Any OpenAI-compatible endpoint works by changing the base URL in Settings.

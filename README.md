# Cairn

A private learning navigator with memory. Desktop app for macOS and Windows.

Cairn starts from a goal, not a topic. The app takes one sentence, asks a few AI-generated questions with options, and proposes a map of the areas that goal requires. The learner corrects the map: **enough**, **go deeper**, or **set aside**. It then compares the map with what the learner has seen, practiced, or proven, and teaches the next gap in a short path.

Multiple goals stay active. The Home screen has a switcher, so a career goal and a focused cryptography goal can live side by side.

Checks are optional. A lesson can be marked as **seen** and the learner keeps moving. If they want to test themselves, an optional check records **practiced** or **proven**. Proven capabilities can be skipped in future lessons; seen ones are used as context, not as proof.

Over time the goal map and the capability map grow together. A gentle review queue keeps practiced and proven items fresh, and Quick Ask answers one-off questions without a plan or a test.

## How it works

1. Name a goal in one sentence.
2. The AI asks 3–5 short questions with options. Answer with taps, not long text.
3. The AI proposes a goal map: 3–9 areas with current level, target level, and priority.
4. Mark areas **enough**, **go deeper**, or **not interested**.
5. Start the next gap as a 2–8 lesson path.
6. Finish a lesson as **seen**, or take the optional check for **practiced** / **proven**.
7. The map updates. The next gap is recommended. Nothing is repeated.
8. Add more goals whenever you want; use the Home switcher to move between them.

Artifact import (resume, GitHub, portfolio) is planned but not in this version.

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
| `npm run smoke:flow` | Full mock-AI goal flow in a temporary data folder |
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

The database stores goals, goal areas, mastery state, lessons, evidence, reviews, and the learner profile. The API key is stored with the OS keychain through Electron `safeStorage`, never in the database or settings.

## Provider

The default provider is OpenCode Go:

- Base URL `https://opencode.ai/inference/go/openai/v1`
- `Authorization: Bearer <key>`
- `User-Agent` identifies the app
- `x-opencode-session` is stable per conversation

Any OpenAI-compatible endpoint works by changing the base URL in Settings.

## Product documents

- `PRODUCT.md` — the product brief: problem, goal map, mastery model, next experiments.
- `PLAN.md` — the original v0.1 build plan, kept as a historical record.

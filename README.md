# Cairn

A private learning navigator with memory. Desktop app for macOS and Windows.

Cairn starts from a goal, not a topic. The app takes one sentence, asks a few AI-generated questions with options, and proposes a map of the areas that goal requires. The learner corrects the map: **enough**, **go deeper**, or **set aside**. It then compares the map with what the learner has seen, practiced, or proven, and teaches the next gap in a short path.

Multiple goals stay active. The Home screen has a switcher, so a career goal and a focused cryptography goal can live side by side.

Checks are optional. A lesson can be marked as **seen** and the learner keeps moving. If they want to test themselves, an optional check records **practiced** or **proven**. Proven capabilities can be skipped in future lessons; seen ones are used as context, not as proof.

Over time the goal map and the capability map grow together. A gentle review queue keeps practiced and proven items fresh, and Quick Ask answers one-off questions without a plan or a test.

Before it answers, asks questions, builds a map or plan, or teaches a lesson, Cairn can check free public sources and show them as **Sources**. Search is optional, never uses a paid search vendor, and never runs during grading.

## How it works

1. Name a goal in one sentence.
2. The AI asks 3–5 short questions with options. Answer with taps, or add your own short answer when none fit.
3. The AI proposes a goal map: 3–9 areas with current level, target level, and priority.
4. Mark areas **enough**, **go deeper**, or **not interested**.
5. Start the next gap as a 2–8 lesson path.
6. Finish a lesson as **seen**, or take the optional check for **practiced** / **proven**.
7. The map updates. The next gap is recommended. Nothing is repeated.
8. Add more goals whenever you want; use the Home switcher to move between them.

## Sources

Cairn uses free, public source APIs instead of a search engine or a paid search vendor:

- Wikipedia for overviews and definitions
- OpenAlex and Crossref for papers and metadata
- arXiv for STEM preprints
- GitHub for repositories and code
- Stack Exchange for programming questions
- Internet Archive and Open Library for books and media

Sources are fetched before answers, questionnaire generation, goal maps, plans, lessons, Quick Ask, writeback, and placement questions. They are passed to the model as untrusted reference data, cited as `[1]`, `[2]`, and shown in the interface under **Sources**. The app never fetches full pages, crawls sites, or builds a vector index.

Results must match the lesson topic, not just a shared word like “academic” or “method”. If the first query produces too few relevant results, Cairn tries one more query built from the topic, area, step, test prompt, and discussion. When the relevance check is enabled, a small model call then removes candidates that do not fit the lesson. Showing no sources is preferred over showing unrelated ones. The final list is capped at **6 sources**, with at most **2 per free source**; SearXNG may return many candidates, but only the top relevant 6 are displayed.

Search is on by default. Settings lets the learner turn it off, choose which free sources to use, add an optional contact email for OpenAlex/Crossref, and save optional free GitHub or Stack Exchange keys. Results are cached locally for 24 hours. Grading never calls search.

### Optional SearXNG backend

For general web results, Settings can switch from the free source APIs to a SearXNG instance. Cairn does not bundle SearXNG: run it yourself with Docker or Python using [SearXNG's installation docs](https://docs.searxng.org/admin/installation.html), enable JSON in `searxng/settings.yml`:

```yaml
search:
  formats:
    - html
    - json
```

Then set the base URL in Settings, for example `http://127.0.0.1:8080`, and use **Test search**. Cairn calls `{url}/search?q=...&format=json`, applies the same relevance filter as the free sources, and shows the results under **Sources**. Public SearXNG instances often disable JSON or rate-limit clients, so a local instance is more reliable.

Free APIs have rate limits and sometimes fail or return weak matches. The app treats a source failure as a missing source, not as a reason to stop the action.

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

## Releases

Branch pushes run CI and upload macOS and Windows build artifacts. Pushing a version tag creates a GitHub Release with both installers:

```bash
git tag v0.2.0
git push origin v0.2.0
```

The tag must match `package.json` (for example, tag `v0.2.0` requires version `0.2.0`). The release workflow builds a macOS DMG for both Intel and Apple Silicon and a Windows x64 NSIS installer, then publishes them with generated release notes.

Builds are currently unsigned and not notarized. macOS may show a Gatekeeper warning and Windows may show a SmartScreen warning until signing credentials are configured.

## Data

Everything lives in the OS application-support folder:

```
<userData>/data/knowledge.db     SQLite database (includes the 24h source cache)
<userData>/data/prompts/*.md     editable teaching rulebook
<userData>/exports/              JSON/CSV exports
<userData>/credentials.bin       encrypted model API key
<userData>/search-credentials.bin  encrypted optional search keys
```

The database stores goals, goal areas, mastery state, lessons, evidence, reviews, the learner profile, and the sources attached to goals, topics, and messages. API keys and optional search keys are stored with the OS keychain through Electron `safeStorage`, never in the database or settings.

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

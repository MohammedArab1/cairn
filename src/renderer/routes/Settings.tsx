import { useEffect, useMemo, useState } from 'react'
import type {
  AppInfo,
  DataActionResult,
  KeyStatus,
  ModelInfo,
  SearchKeyProvider,
  SearchKeyStatus,
  SearchTestResult,
  Settings as AppSettings,
  TestResult
} from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../shared/types'
import {
  FREE_SEARCH_SOURCE_IDS,
  SEARCH_SOURCE_DESCRIPTIONS,
  SEARCH_SOURCE_LABELS
} from '../../shared/search'
import type { FreeSearchSourceId } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { SourcesList } from '../components/SourcesList'
import { Button, Field, inputClass, Section, StatusText, type UiStatus } from '../components/ui'

function DetailRow({
  label,
  value,
  mono
}: {
  label: string
  value?: string
  mono?: boolean
}): React.JSX.Element {
  return (
    <div className="border-b border-line/70 pb-2 last:border-0">
      <dt className="text-[11px] uppercase tracking-[0.12em] text-muted">{label}</dt>
      <dd className={`mt-1 break-all text-ink ${mono ? 'font-mono text-xs' : 'text-sm'}`}>
        {value || '—'}
      </dd>
    </div>
  )
}

export default function Settings(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [keyStatus, setKeyStatus] = useState<KeyStatus | null>(null)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [loadingModels, setLoadingModels] = useState(false)
  const [keyInput, setKeyInput] = useState('')
  const [saveStatus, setSaveStatus] = useState<UiStatus>({ kind: 'idle' })
  const [keyMessage, setKeyMessage] = useState<UiStatus>({ kind: 'idle' })
  const [testResult, setTestResult] = useState<TestResult | null>(null)
  const [testing, setTesting] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dataStatus, setDataStatus] = useState<UiStatus>({ kind: 'idle' })
  const [dataPath, setDataPath] = useState<string | null>(null)
  const [searchKeys, setSearchKeys] = useState<SearchKeyStatus | null>(null)
  const [searchKeyInputs, setSearchKeyInputs] = useState<{
    github: string
    stackexchange: string
  }>({ github: '', stackexchange: '' })
  const [searchKeyStatus, setSearchKeyStatus] = useState<UiStatus>({ kind: 'idle' })
  const [searchTestQuery, setSearchTestQuery] = useState('JavaScript closures')
  const [searchTestResult, setSearchTestResult] = useState<SearchTestResult | null>(null)
  const [searchTesting, setSearchTesting] = useState(false)

  useEffect(() => {
    let cancelled = false

    if (!window.api) {
      setLoadError('The preload bridge is unavailable.')
      return
    }

    void (async () => {
      const [loadedSettings, loadedInfo, loadedKey, loadedModels, loadedSearchKeys] =
        await Promise.all([
          window.api.settings.get(),
          window.api.app.info(),
          window.api.key.status(),
          window.api.provider.models(),
          window.api.search.keys()
        ])
      if (cancelled) return
      setSettings(loadedSettings)
      setInfo(loadedInfo)
      setKeyStatus(loadedKey)
      setModels(loadedModels.models)
      setModelsError(loadedModels.error ?? null)
      setSearchKeys(loadedSearchKeys)
    })().catch((error: unknown) => {
      if (!cancelled) setLoadError(error instanceof Error ? error.message : String(error))
    })

    return () => {
      cancelled = true
    }
  }, [])

  const modelOptions = useMemo(() => {
    if (!settings) return []
    const options = new Map<string, string>()
    for (const model of models) options.set(model.id, model.name)
    if (!options.has(settings.model)) options.set(settings.model, `${settings.model} (current)`)
    return Array.from(options, ([id, name]) => ({ id, name }))
  }, [models, settings])

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
    setSettings((current) => (current ? { ...current, [key]: value } : current))
  }

  function changeProvider(provider: AppSettings['provider']): void {
    setSettings((current) => {
      if (!current) return current
      if (provider === 'opencode-go') {
        return {
          ...current,
          provider,
          baseUrl: DEFAULT_SETTINGS.baseUrl,
          model: DEFAULT_SETTINGS.model
        }
      }
      if (provider === 'mock') {
        return { ...current, provider, model: 'mock-1' }
      }
      return { ...current, provider }
    })
  }

  async function refreshModelsFor(current: AppSettings): Promise<void> {
    setLoadingModels(true)
    setModelsError(null)
    try {
      const result = await window.api.provider.models(current)
      setModels(result.models)
      setModelsError(result.error ?? null)
    } catch (error) {
      setModelsError(error instanceof Error ? error.message : String(error))
    } finally {
      setLoadingModels(false)
    }
  }

  async function refreshModels(): Promise<void> {
    if (settings) await refreshModelsFor(settings)
  }

  async function save(): Promise<void> {
    if (!settings) return
    setSaveStatus({ kind: 'busy', message: 'Saving…' })
    const result = await window.api.settings.set(settings)
    if (result.ok && result.settings) {
      setSettings(result.settings)
      setTestResult(null)
      setSaveStatus({ kind: 'ok', message: 'Saved.' })
      void refreshModelsFor(result.settings)
    } else {
      setSaveStatus({ kind: 'error', message: result.error ?? 'Could not save.' })
    }
  }

  async function saveKey(): Promise<void> {
    if (!keyInput.trim()) return
    setKeyMessage({ kind: 'busy', message: 'Saving key…' })
    const result = await window.api.key.set(keyInput)
    if (result.ok) {
      setKeyInput('')
      setKeyStatus(await window.api.key.status())
      setKeyMessage({ kind: 'ok', message: 'Key saved in the OS keychain.' })
    } else {
      setKeyMessage({ kind: 'error', message: result.error ?? 'Could not save the key.' })
    }
  }

  async function clearKey(): Promise<void> {
    if (!window.confirm('Remove the saved API key from this computer?')) return
    const result = await window.api.key.clear()
    if (result.ok) {
      setKeyStatus(await window.api.key.status())
      setTestResult(null)
      setKeyMessage({ kind: 'ok', message: 'Key removed.' })
    } else {
      setKeyMessage({ kind: 'error', message: result.error ?? 'Could not remove the key.' })
    }
  }

  async function runDataAction(
    busy: string,
    success: string,
    action: () => Promise<DataActionResult>,
    confirmation?: string
  ): Promise<void> {
    if (confirmation && !window.confirm(confirmation)) return

    setDataStatus({ kind: 'busy', message: busy })
    setDataPath(null)

    try {
      const result = await action()
      if (result.ok) {
        setDataPath(result.path ?? null)
        setDataStatus({ kind: 'ok', message: success })
      } else {
        setDataStatus({ kind: 'error', message: result.error })
      }
    } catch (caught) {
      setDataStatus({
        kind: 'error',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    }
  }

  async function testConnection(): Promise<void> {
    if (!settings) return
    setTesting(true)
    setTestResult(null)
    try {
      setTestResult(await window.api.provider.test(settings))
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : String(error)
      })
    } finally {
      setTesting(false)
    }
  }

  async function resetTeachingPrompts(): Promise<void> {
    if (
      !window.confirm(
        'Replace the editable prompt files with the shipped defaults? Your prompt edits will be lost.'
      )
    ) {
      return
    }

    setDataStatus({ kind: 'busy', message: 'Resetting prompts…' })
    setDataPath(null)

    try {
      const result = await window.api.app.resetPrompts()
      if (result.ok) {
        setDataStatus({ kind: 'ok', message: `Prompt files reset (${result.count}).` })
        setInfo(await window.api.app.info())
      } else {
        setDataStatus({ kind: 'error', message: result.error })
      }
    } catch (caught) {
      setDataStatus({
        kind: 'error',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    }
  }

  function changeSearchBackend(backend: AppSettings['searchBackend']): void {
    update('searchBackend', backend)
    setSearchTestResult(null)
  }

  function toggleSearchSource(sourceId: FreeSearchSourceId): void {
    setSettings((current) => {
      if (!current) return current
      const active = current.searchSources.includes(sourceId)
      return {
        ...current,
        searchSources: active
          ? current.searchSources.filter((id) => id !== sourceId)
          : [...current.searchSources, sourceId]
      }
    })
    setSearchTestResult(null)
  }

  async function saveSearchKey(provider: SearchKeyProvider): Promise<void> {
    const key = searchKeyInputs[provider].trim()
    if (!key) return

    setSearchKeyStatus({ kind: 'busy', message: 'Saving search key…' })
    try {
      const result = await window.api.search.setKey(provider, key)
      if (result.ok) {
        setSearchKeyInputs((current) => ({ ...current, [provider]: '' }))
        setSearchKeys(await window.api.search.keys())
        setSearchKeyStatus({ kind: 'ok', message: 'Search key saved.' })
      } else {
        setSearchKeyStatus({ kind: 'error', message: result.error ?? 'Could not save the key.' })
      }
    } catch (caught) {
      setSearchKeyStatus({
        kind: 'error',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    }
  }

  async function clearSearchKey(provider: SearchKeyProvider): Promise<void> {
    if (!window.confirm('Remove the saved search key?')) return
    setSearchKeyStatus({ kind: 'busy', message: 'Removing search key…' })
    try {
      const result = await window.api.search.clearKey(provider)
      if (result.ok) {
        setSearchKeys(await window.api.search.keys())
        setSearchKeyStatus({ kind: 'ok', message: 'Search key removed.' })
      } else {
        setSearchKeyStatus({ kind: 'error', message: result.error ?? 'Could not remove the key.' })
      }
    } catch (caught) {
      setSearchKeyStatus({
        kind: 'error',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    }
  }

  async function testSearch(): Promise<void> {
    setSearchTesting(true)
    setSearchTestResult(null)
    try {
      const result = await window.api.search.test(
        searchTestQuery.trim() || 'JavaScript closures',
        settings ?? undefined
      )
      setSearchTestResult(result)
    } catch (caught) {
      setSearchTestResult({
        ok: false,
        error: caught instanceof Error ? caught.message : String(caught)
      })
    } finally {
      setSearchTesting(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        description="Provider, learning defaults, and where your data lives."
      />

      {loadError ? (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {loadError}
        </div>
      ) : null}

      {!settings ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <div className="space-y-6">
          <Section
            title="Model provider"
            description="Cairn talks to an OpenAI-compatible endpoint. The default is OpenCode Go."
          >
            <Field label="Provider">
              <select
                value={settings.provider}
                onChange={(event) => changeProvider(event.target.value as AppSettings['provider'])}
                className={inputClass}
              >
                <option value="opencode-go">OpenCode Go</option>
                <option value="openai-compatible">OpenAI-compatible endpoint</option>
                <option value="mock">Mock (no network)</option>
              </select>
            </Field>

            {settings.provider !== 'mock' ? (
              <Field label="Base URL" hint="The OpenAI-compatible root, ending in /v1.">
                <input
                  value={settings.baseUrl}
                  onChange={(event) => update('baseUrl', event.target.value)}
                  spellCheck={false}
                  className={`${inputClass} font-mono text-xs`}
                />
              </Field>
            ) : (
              <p className="rounded-xl border border-line bg-sand/40 p-3 text-sm text-muted">
                Mock mode returns canned replies. No request leaves this computer.
              </p>
            )}

            <Field
              label="Model"
              hint="The list comes from the provider's /models endpoint. Refresh after changing the base URL."
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={settings.model}
                  onChange={(event) => update('model', event.target.value)}
                  className={inputClass}
                  disabled={settings.provider === 'mock'}
                >
                  {modelOptions.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  onClick={() => void refreshModels()}
                  disabled={loadingModels}
                  className="shrink-0"
                >
                  {loadingModels ? 'Loading…' : 'Refresh'}
                </Button>
              </div>
              {modelsError ? (
                <p className="mt-2 text-xs leading-relaxed text-amber-700">
                  Using the fallback list: {modelsError}
                </p>
              ) : null}
            </Field>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="primary" onClick={() => void save()}>
                {saveStatus.kind === 'busy' ? 'Saving…' : 'Save settings'}
              </Button>
              <Button type="button" onClick={() => void testConnection()} disabled={testing}>
                {testing ? 'Testing…' : 'Test connection'}
              </Button>
              <StatusText status={saveStatus} />
            </div>

            {testResult ? (
              <div
                className={`rounded-xl border p-4 text-sm ${
                  testResult.ok
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-red-200 bg-red-50/70'
                }`}
              >
                <p
                  className={`font-medium ${testResult.ok ? 'text-emerald-800' : 'text-red-800'}`}
                >
                  {testResult.ok ? 'Connection works.' : 'Connection failed.'}
                </p>
                <p className="mt-1 text-stone-700">{testResult.message}</p>
                {testResult.ok ? (
                  <p className="mt-1 text-xs text-stone-500">
                    {testResult.model} · {testResult.latencyMs} ms
                    {testResult.reply ? ` · “${testResult.reply}”` : ''}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Section>

          <Section
            title="API key"
            description="Stored with the operating system keychain. It never enters the database and never reaches the interface."
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span
                className={`h-2 w-2 rounded-full ${
                  keyStatus?.hasKey ? 'bg-emerald-500' : 'bg-stone-400'
                }`}
              />
              <span>{keyStatus?.hasKey ? 'A key is saved.' : 'No key saved.'}</span>
              {keyStatus && !keyStatus.encryptionAvailable ? (
                <span className="text-red-700">OS encryption is unavailable.</span>
              ) : null}
            </div>

            <Field
              label={keyStatus?.hasKey ? 'Replace key' : 'Add key'}
              hint="Paste the key from the OpenCode console."
            >
              <input
                type="password"
                value={keyInput}
                onChange={(event) => setKeyInput(event.target.value)}
                placeholder="sk-…"
                autoComplete="off"
                spellCheck={false}
                className={`${inputClass} font-mono text-xs`}
              />
            </Field>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="primary"
                onClick={() => void saveKey()}
                disabled={!keyInput.trim()}
              >
                Save key
              </Button>
              {keyStatus?.hasKey ? (
                <Button type="button" variant="danger" onClick={() => void clearKey()}>
                  Remove key
                </Button>
              ) : null}
              <StatusText status={keyMessage} />
            </div>
          </Section>

          <Section
            title="Learning defaults"
            description="Used when a new topic starts. Each topic can override these."
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Explanation style">
                <select
                  value={settings.explanationStyle}
                  onChange={(event) =>
                    update('explanationStyle', event.target.value as AppSettings['explanationStyle'])
                  }
                  className={inputClass}
                >
                  <option value="examples-first">Examples first</option>
                  <option value="theory-first">Theory first</option>
                </select>
              </Field>

              <Field label="Correction tone">
                <select
                  value={settings.correctionTone}
                  onChange={(event) =>
                    update('correctionTone', event.target.value as AppSettings['correctionTone'])
                  }
                  className={inputClass}
                >
                  <option value="direct">Direct</option>
                  <option value="gentle">Gentle</option>
                </select>
              </Field>

              <Field label="Session length (minutes)">
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={settings.defaultSessionMinutes}
                  onChange={(event) =>
                    update('defaultSessionMinutes', Number(event.target.value))
                  }
                  className={inputClass}
                />
              </Field>

              <Field label="Streaming replies">
                <label className="flex items-center gap-2 text-sm text-stone-700">
                  <input
                    type="checkbox"
                    checked={settings.streaming}
                    onChange={(event) => update('streaming', event.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                  Show replies as they are written
                </label>
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="primary" onClick={() => void save()}>
                {saveStatus.kind === 'busy' ? 'Saving…' : 'Save settings'}
              </Button>
              <StatusText status={saveStatus} />
            </div>
          </Section>

          <Section
            title="Sources"
            description="Optional source search before answers, questions, maps, plans, and lessons. Grading never uses search."
          >
            <label className="flex items-start gap-3 rounded-xl border border-line bg-white/60 p-4">
              <input
                type="checkbox"
                checked={settings.searchEnabled}
                onChange={(event) => update('searchEnabled', event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-teal-700"
              />
              <span>
                <span className="block text-sm font-medium text-ink">
                  Search before AI actions
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Queries go to the selected backend. Sources are used for answers, questions, maps,
                  plans, and lessons — never for grading.
                </span>
              </span>
            </label>

            <div>
              <p className="text-[13px] font-medium text-ink">Backend</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <label
                  className={`flex items-start gap-2 rounded-xl border bg-white/60 p-3 text-sm ${
                    settings.searchBackend === 'sources'
                      ? 'border-accent/60 ring-1 ring-accent/15'
                      : 'border-line'
                  }`}
                >
                  <input
                    type="radio"
                    name="search-backend"
                    checked={settings.searchBackend === 'sources'}
                    onChange={() => changeSearchBackend('sources')}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"
                  />
                  <span>
                    <span className="block font-medium text-ink">Free source APIs</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      Wikipedia, OpenAlex, GitHub, Stack Exchange, and optional academic/book
                      sources. No key required.
                    </span>
                  </span>
                </label>

                <label
                  className={`flex items-start gap-2 rounded-xl border bg-white/60 p-3 text-sm ${
                    settings.searchBackend === 'searxng'
                      ? 'border-accent/60 ring-1 ring-accent/15'
                      : 'border-line'
                  }`}
                >
                  <input
                    type="radio"
                    name="search-backend"
                    data-testid="search-backend-searxng"
                    checked={settings.searchBackend === 'searxng'}
                    onChange={() => changeSearchBackend('searxng')}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"
                  />
                  <span>
                    <span className="block font-medium text-ink">SearXNG</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      General web results from a SearXNG instance you run or host.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-line bg-white/60 p-4">
              <input
                type="checkbox"
                checked={settings.searchRelevanceCheck}
                onChange={(event) => update('searchRelevanceCheck', event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-teal-700"
              />
              <span>
                <span className="block text-sm font-medium text-ink">
                  Check source relevance with the model
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Adds one small model call when sources are found. It rejects results that only
                  share a keyword and keeps the ones that fit this lesson.
                </span>
              </span>
            </label>

            {settings.searchBackend === 'sources' ? (
              <>
              <div>
                <p className="text-[13px] font-medium text-ink">Enabled sources</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {FREE_SEARCH_SOURCE_IDS.map((sourceId) => (
                    <label
                      key={sourceId}
                      className="flex items-start gap-2 rounded-xl border border-line bg-white/60 p-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={settings.searchSources.includes(sourceId)}
                        onChange={() => toggleSearchSource(sourceId)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"
                      />
                      <span>
                        <span className="block font-medium text-ink">
                          {SEARCH_SOURCE_LABELS[sourceId]}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                          {SEARCH_SOURCE_DESCRIPTIONS[sourceId]}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <Field
                label="Contact email for OpenAlex and Crossref"
                hint="Optional. These APIs ask for a contact address so they can rate-limit politely."
              >
                <input
                  type="email"
                  value={settings.searchContactEmail}
                  onChange={(event) => update('searchContactEmail', event.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </Field>
              </>
            ) : (
              <>
                <Field
                  label="SearXNG URL"
                  hint="The base URL of a running instance. Cairn appends /search?format=json."
                >
                  <input
                    type="url"
                    data-testid="searxng-url"
                    value={settings.searxngUrl}
                    onChange={(event) => {
                      update('searxngUrl', event.target.value)
                      setSearchTestResult(null)
                    }}
                    placeholder="http://127.0.0.1:8080"
                    className={inputClass}
                  />
                </Field>

                <div className="rounded-xl border border-line bg-sand/30 p-4 text-xs leading-relaxed text-stone-700">
                  <p className="text-sm font-medium text-ink">Enable the JSON API</p>
                  <p className="mt-1">
                    SearXNG disables JSON by default. In <code className="font-mono">settings.yml</code>,
                    make sure the search formats include <code className="font-mono">json</code>:
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-white/70 p-3 font-mono text-[11px] leading-relaxed text-stone-700">{`search:
  formats:
    - html
    - json`}</pre>
                  <p className="mt-2">
                    Restart SearXNG, then use Test search below. Public instances often disable JSON
                    and rate-limit clients; a local instance is more reliable.
                  </p>
                </div>
              </>
            )}

            <div data-testid="search-test-panel" className="rounded-xl border border-line bg-sand/30 p-4">
              <p className="text-sm font-medium text-ink">Test source search</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                This uses the settings above, even before you save.
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  value={searchTestQuery}
                  onChange={(event) => setSearchTestQuery(event.target.value)}
                  placeholder="What do you want to search for?"
                  className={`${inputClass} flex-1`}
                />
                <Button
                  type="button"
                  data-testid="search-test-button"
                  onClick={() => void testSearch()}
                  disabled={searchTesting}
                >
                  {searchTesting ? 'Searching…' : 'Test search'}
                </Button>
              </div>
              {searchTestResult?.ok ? (
                <div className="mt-3">
                  {searchTestResult.sources.length > 0 ? (
                    <SourcesList sources={searchTestResult.sources} />
                  ) : null}
                  {searchTestResult.errors.length > 0 ? (
                    <p
                      className={`mt-2 text-xs ${
                        searchTestResult.sources.length > 0 ? 'text-amber-800' : 'text-red-700'
                      }`}
                    >
                      {searchTestResult.sources.length > 0
                        ? 'Some sources were unavailable'
                        : 'Search failed'}
                      : {searchTestResult.errors.join(' · ')}
                    </p>
                  ) : searchTestResult.sources.length === 0 ? (
                    <p className="mt-2 text-xs text-muted">No sources found.</p>
                  ) : null}
                </div>
              ) : searchTestResult ? (
                <p className="mt-3 text-sm text-red-700">{searchTestResult.error}</p>
              ) : null}
            </div>

            {settings.searchBackend === 'sources' ? (
              <div>
                <p className="text-[13px] font-medium text-ink">Optional free search keys</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  GitHub and Stack Exchange work without keys, but their rate limits are lower. A free
                  personal token or key raises the limits.
                </p>
                <div className="mt-3 space-y-3">
                  <div className="rounded-xl border border-line bg-white/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-ink">GitHub token</span>
                      <span className="text-xs text-muted">
                        {searchKeys?.github ? 'Saved' : 'Not saved'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="password"
                        value={searchKeyInputs.github}
                        onChange={(event) =>
                          setSearchKeyInputs((current) => ({
                            ...current,
                            github: event.target.value
                          }))
                        }
                        placeholder="ghp_…"
                        autoComplete="off"
                        className={`${inputClass} flex-1 font-mono text-xs`}
                      />
                      <Button type="button" onClick={() => void saveSearchKey('github')}>
                        Save
                      </Button>
                      {searchKeys?.github ? (
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => void clearSearchKey('github')}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-xl border border-line bg-white/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-ink">Stack Exchange key</span>
                      <span className="text-xs text-muted">
                        {searchKeys?.stackexchange ? 'Saved' : 'Not saved'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="password"
                        value={searchKeyInputs.stackexchange}
                        onChange={(event) =>
                          setSearchKeyInputs((current) => ({
                            ...current,
                            stackexchange: event.target.value
                          }))
                        }
                        placeholder="Stack Apps key"
                        autoComplete="off"
                        className={`${inputClass} flex-1 font-mono text-xs`}
                      />
                      <Button type="button" onClick={() => void saveSearchKey('stackexchange')}>
                        Save
                      </Button>
                      {searchKeys?.stackexchange ? (
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => void clearSearchKey('stackexchange')}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="mt-2">
                  <StatusText status={searchKeyStatus} />
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="primary" onClick={() => void save()}>
                {saveStatus.kind === 'busy' ? 'Saving…' : 'Save settings'}
              </Button>
              <StatusText status={saveStatus} />
            </div>
          </Section>

          <Section
            title="Data"
            description="One SQLite database and a folder of editable prompt files. Nothing leaves this computer except model and source-search requests."
          >
            <dl className="grid gap-3">
              <DetailRow label="Data folder" value={info?.dataDir} mono />
              <DetailRow
                label="Database"
                value={
                  info
                    ? `schema v${info.dbVersion} · ${info.dbTables} tables · ${info.sqliteDriver}`
                    : undefined
                }
              />
              <DetailRow
                label="Prompt files"
                value={info ? `${info.promptCount} files in ${info.promptsDir}` : undefined}
                mono
              />
              <DetailRow
                label="Built-in node:sqlite"
                value={info?.nodeSqlite ? 'available' : 'not available'}
              />
            </dl>

            <div className="rounded-xl border border-line bg-sand/30 p-4">
              <p className="text-sm font-medium text-ink">Export, backup, restore</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Export writes JSON and CSV. Backup writes a SQLite snapshot you can restore later.
                Restoring or resetting restarts the app.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() =>
                    void runDataAction('Exporting…', 'Export complete.', () =>
                      window.api.data.export()
                    )
                  }
                >
                  Export data
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    void runDataAction('Backing up…', 'Backup complete.', () =>
                      window.api.data.backup()
                    )
                  }
                >
                  Back up database
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    void runDataAction(
                      'Restoring…',
                      'Restored. The app is restarting…',
                      () => window.api.data.restore(),
                      'Restore a backup? This replaces the current database. A safety copy of the current database is kept first.'
                    )
                  }
                >
                  Restore backup
                </Button>
              </div>

              <div className="mt-3">
                <Button
                  type="button"
                  variant="danger"
                  onClick={() =>
                    void runDataAction(
                      'Resetting…',
                      'Reset. The app is restarting…',
                      () => window.api.data.reset(),
                      'Reset all learning data? This deletes goals, areas, lessons, evidence, and prompt edits. The API key, exports, and backups are kept.'
                    )
                  }
                >
                  Reset learning data
                </Button>
              </div>

              <div className="mt-3">
                <StatusText status={dataStatus} />
              </div>
              {dataPath ? (
                <p className="mt-2 break-all font-mono text-[11px] text-muted">{dataPath}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => void window.api.app.openDataFolder()}>
                Open data folder
              </Button>
              <Button type="button" onClick={() => void resetTeachingPrompts()}>
                Reset teaching prompts
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Prompt files are copied once and keep your edits. Use this after an app update if the
              old lesson wording persists. It replaces them with the shipped defaults.
            </p>
          </Section>

          <Section title="About" description="Versions and platform.">
            <dl className="grid gap-3 sm:grid-cols-2">
              <DetailRow label="Cairn" value={info?.version} />
              <DetailRow label="Electron" value={info?.electron} />
              <DetailRow label="Chromium" value={info?.chrome} />
              <DetailRow label="Node" value={info?.node} />
              <DetailRow label="Platform" value={info?.platform} />
              <DetailRow label="DB file" value={info?.dbPath} mono />
            </dl>
          </Section>
        </div>
      )}
    </div>
  )
}

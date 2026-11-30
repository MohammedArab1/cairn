import { useEffect, useState } from 'react'
import type { Suggestion, TopicSummary } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function Stat({
  label,
  value,
  note
}: {
  label: string
  value: string
  note: string
}): React.JSX.Element {
  return (
    <div className="h-full rounded-2xl border border-line bg-white/60 p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 font-serif text-3xl text-ink">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  )
}

export default function Home(): React.JSX.Element {
  const [topic, setTopic] = useState('')
  const [topics, setTopics] = useState<TopicSummary[]>([])
  const [capabilities, setCapabilities] = useState(0)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [suggestionSource, setSuggestionSource] = useState<'model' | 'frontier'>('frontier')
  const [loadingSuggestions, setLoadingSuggestions] = useState(true)
  const [refreshingSuggestions, setRefreshingSuggestions] = useState(false)

  const startTopic = useUi((state) => state.startTopic)
  const openTopic = useUi((state) => state.openTopic)
  const dueCount = useUi((state) => state.dueCount)
  const setRoute = useUi((state) => state.setRoute)

  useEffect(() => {
    if (!window.api) {
      setLoadingSuggestions(false)
      return
    }

    let cancelled = false

    void (async () => {
      try {
        const [topicList, nodeCount] = await Promise.all([
          window.api.topics.list(),
          window.api.knowledge.count()
        ])
        if (cancelled) return

        setTopics(topicList)
        setCapabilities(nodeCount)

        const recommendation = await window.api.recommend.get()
        if (!cancelled && recommendation.ok) {
          setSuggestions(recommendation.suggestions)
          setSuggestionSource(recommendation.source)
        }
      } catch {
        // The page still works without suggestions.
      } finally {
        if (!cancelled) setLoadingSuggestions(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  async function refreshSuggestions(): Promise<void> {
    if (!window.api || refreshingSuggestions) return
    setRefreshingSuggestions(true)
    try {
      const result = await window.api.recommend.get(true)
      if (result.ok) {
        setSuggestions(result.suggestions)
        setSuggestionSource(result.source)
      }
    } catch {
      // Keep the existing strip if refresh fails.
    } finally {
      setRefreshingSuggestions(false)
    }
  }

  function openSuggestion(suggestion: Suggestion): void {
    if (topics.some((item) => item.slug === suggestion.topicSlug)) {
      openTopic(suggestion.topicSlug)
    } else {
      startTopic(suggestion.topic)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Home"
        title="What do you want to learn?"
        description="Name a topic. Cairn will ask three short questions, build a plan of small steps, and test you at each step."
      />

      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (topic.trim()) startTopic(topic.trim())
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <input
          autoFocus
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder="e.g. the Dhu al-Qarnayn debate, list comprehensions, the Ottoman tax system"
          className={`${inputClass} sm:flex-1`}
        />
        <Button type="submit" variant="primary" disabled={!topic.trim()} className="sm:px-6">
          Start
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted">Press Enter to start. You can edit the plan before learning.</p>

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          data-testid="home-due"
          onClick={() => setRoute('review')}
          className="h-full text-left transition hover:-translate-y-0.5"
        >
          <Stat
            label="Due for review"
            value={String(dueCount)}
            note={dueCount > 0 ? 'Ready to review' : 'Nothing scheduled yet'}
          />
        </button>
        <Stat
          label="Capabilities"
          value={loadingSuggestions ? '—' : String(capabilities)}
          note="The graph fills as you learn"
        />
        <Stat
          label="Suggestions"
          value={loadingSuggestions ? '—' : String(suggestions.length)}
          note={suggestions.length > 0 ? 'Ready on the strip below' : 'Finish a lesson to open the frontier'}
        />
      </div>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Suggested next
            </p>
            <h2 className="mt-1 font-serif text-xl text-ink">Where to go from here</h2>
          </div>
          <div className="flex items-center gap-3">
            {suggestions.length > 0 ? (
              <span className="text-[11px] text-muted">
                {suggestionSource === 'model' ? 'Tailored to your graph' : 'From your graph'}
              </span>
            ) : null}
            <Button
              type="button"
              data-testid="suggestions-refresh"
              disabled={loadingSuggestions || refreshingSuggestions}
              onClick={() => void refreshSuggestions()}
            >
              {refreshingSuggestions ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        </div>

        {loadingSuggestions ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="rounded-2xl border border-line bg-white/60 p-5">
                <div className="h-2 w-16 animate-pulse rounded bg-sand" />
                <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-sand" />
                <div className="mt-2 h-3 w-full animate-pulse rounded bg-sand" />
                <div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-sand" />
              </div>
            ))}
          </div>
        ) : suggestions.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-line bg-white/40 p-8 text-center">
            <p className="font-serif text-lg text-ink">No suggestions yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
              Finish a lesson so the frontier opens, then come back. Cairn will suggest the next
              reachable capability instead of starting from zero.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {suggestions.map((suggestion) => {
              const existing = topics.some((item) => item.slug === suggestion.topicSlug)
              return (
                <button
                  key={`${suggestion.topicSlug}-${suggestion.nodeIds.join('-')}`}
                  type="button"
                  data-testid="suggestion-card"
                  onClick={() => openSuggestion(suggestion)}
                  className="group flex h-full flex-col rounded-2xl border border-line bg-white/60 p-5 text-left transition hover:-translate-y-0.5 hover:border-stone-300 hover:bg-white"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                    {suggestion.topic}
                  </p>
                  <p className="mt-1 font-serif text-lg leading-snug text-ink">
                    {suggestion.nodeLabels[0] ?? suggestion.topic}
                  </p>
                  {suggestion.nodeLabels.length > 1 ? (
                    <p className="mt-0.5 text-[11px] text-muted">
                      +{suggestion.nodeLabels.length - 1} more
                    </p>
                  ) : null}
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-stone-600">
                    {suggestion.reason}
                  </p>
                  <p className="mt-3 text-xs text-muted">
                    {suggestion.estimatedMinutes} min · {existing ? 'Open topic' : 'Start learning'} →
                  </p>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {topics.length > 0 ? (
        <section className="mt-10">
          <div className="flex items-end justify-between">
            <h2 className="font-serif text-xl text-ink">Your topics</h2>
            <p className="text-xs text-muted">{topics.length} saved</p>
          </div>
          <div className="mt-4 space-y-2">
            {topics.map((item) => {
              const percent =
                item.stepCount > 0 ? Math.round((item.passedCount / item.stepCount) * 100) : 0
              return (
                <button
                  key={item.slug}
                  type="button"
                  data-testid="home-topic"
                  onClick={() => openTopic(item.slug)}
                  className="flex w-full items-center justify-between gap-4 rounded-2xl border border-line bg-white/60 px-5 py-4 text-left transition hover:border-stone-300 hover:bg-white"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{item.title}</p>
                    <p className="mt-1 text-xs text-muted">
                      {item.passedCount} of {item.stepCount} steps passed
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-sand">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted">Open</span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      <div className="mt-10 rounded-2xl border border-line bg-white/50 p-6">
        <h2 className="font-serif text-xl text-ink">How it works</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Name a topic, answer three questions, and Cairn builds a short plan of testable steps.
          Each step ends with a test; passing it records evidence and schedules a review. The
          knowledge page shows the resulting graph, and you can correct it by hand.
        </p>
      </div>
    </div>
  )
}

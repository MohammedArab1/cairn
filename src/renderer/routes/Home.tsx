import { useEffect, useState } from 'react'
import type { TopicSummary } from '../../shared/learning'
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
  const startTopic = useUi((state) => state.startTopic)
  const openTopic = useUi((state) => state.openTopic)
  const dueCount = useUi((state) => state.dueCount)
  const setRoute = useUi((state) => state.setRoute)

  useEffect(() => {
    if (!window.api) return
    void window.api.topics
      .list()
      .then(setTopics)
      .catch(() => undefined)
  }, [])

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
        <Stat label="Capabilities" value="0" note="The graph fills as you learn" />
        <Stat label="Suggestions" value="—" note="Arrives after the first topic" />
      </div>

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
          Name a topic, answer three questions, and Cairn builds a short plan of testable steps. Each
          step ends with a test; passing it records evidence and schedules a review. The knowledge
          graph arrives in Phase 5.
        </p>
      </div>
    </div>
  )
}

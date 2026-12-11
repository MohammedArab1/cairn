import { useEffect, useState } from 'react'
import type {
  GoalArea,
  GoalLevel,
  GoalPriority,
  GoalSnapshot,
  GoalSummary,
  GoalTargetLevel,
  TopicSummary
} from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { SourcesList } from '../components/SourcesList'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function levelLabel(level: string): string {
  if (level === 'none') return 'Not started'
  if (level === 'aware') return 'Aware'
  if (level === 'working') return 'Working'
  return 'Deep'
}

function priorityLabel(priority: string): string {
  if (priority === 'high') return 'High priority'
  if (priority === 'low') return 'Low priority'
  return 'Medium priority'
}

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

function AreaRow({
  area,
  isNext,
  startLabel,
  onFeedback,
  onStart,
  onAdjust
}: {
  area: GoalArea
  isNext: boolean
  startLabel: string
  onFeedback: (action: 'enough' | 'deeper' | 'ignore' | 'accept') => void
  onStart: () => void
  onAdjust: (patch: {
    currentLevel?: GoalLevel
    targetLevel?: GoalTargetLevel
    priority?: GoalPriority
  }) => void
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [draftCurrent, setDraftCurrent] = useState<GoalLevel>(area.currentLevel)
  const [draftTarget, setDraftTarget] = useState<GoalTargetLevel>(area.targetLevel)
  const [draftPriority, setDraftPriority] = useState<GoalPriority>(area.priority)

  function startEdit(): void {
    setDraftCurrent(area.currentLevel)
    setDraftTarget(area.targetLevel)
    setDraftPriority(area.priority)
    setEditing(true)
  }

  return (
    <div
      data-testid="goal-area"
      className={`rounded-2xl border p-5 transition ${
        isNext ? 'border-accent/40 bg-white ring-1 ring-accent/10' : 'border-line bg-white/60'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-serif text-lg leading-snug text-ink">{area.title}</h3>
            {isNext ? (
              <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white">
                Next
              </span>
            ) : null}
            {area.status === 'enough' ? (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-600">
                Enough
              </span>
            ) : null}
            {area.status === 'ignored' ? (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-500">
                Set aside
              </span>
            ) : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-stone-600">{area.why}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>
              Current <strong className="font-medium text-stone-700">{levelLabel(area.currentLevel)}</strong>
            </span>
            <span>
              Target <strong className="font-medium text-stone-700">{levelLabel(area.targetLevel)}</strong>
            </span>
            <span>{priorityLabel(area.priority)}</span>
            <button
              type="button"
              onClick={startEdit}
              className="text-stone-500 underline transition hover:text-ink"
            >
              Adjust
            </button>
          </div>

          {editing ? (
            <div className="mt-3 rounded-xl border border-line bg-sand/30 p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.1em] text-muted">Current</span>
                  <select
                    value={draftCurrent}
                    onChange={(event) => setDraftCurrent(event.target.value as GoalLevel)}
                    className={`${inputClass} mt-1`}
                  >
                    <option value="none">Not started</option>
                    <option value="aware">Aware</option>
                    <option value="working">Working</option>
                    <option value="deep">Deep</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.1em] text-muted">Target</span>
                  <select
                    value={draftTarget}
                    onChange={(event) =>
                      setDraftTarget(event.target.value as GoalTargetLevel)
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="aware">Aware</option>
                    <option value="working">Working</option>
                    <option value="deep">Deep</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.1em] text-muted">Priority</span>
                  <select
                    value={draftPriority}
                    onChange={(event) =>
                      setDraftPriority(event.target.value as GoalPriority)
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>
              <div className="mt-2 flex gap-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    onAdjust({
                      currentLevel: draftCurrent,
                      targetLevel: draftTarget,
                      priority: draftPriority
                    })
                    setEditing(false)
                  }}
                >
                  Save
                </Button>
                <Button type="button" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {area.status === 'active' ? (
            <>
              <Button
                type="button"
                variant={isNext ? 'primary' : 'secondary'}
                onClick={onStart}
              >
                {isNext
                  ? startLabel === 'Continue'
                    ? 'Continue here'
                    : 'Start here'
                  : startLabel}
              </Button>
              <Button type="button" onClick={() => onFeedback('enough')}>
                Enough
              </Button>
              <Button type="button" onClick={() => onFeedback('deeper')}>
                Go deeper
              </Button>
              <Button type="button" variant="ghost" onClick={() => onFeedback('ignore')}>
                Not interested
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => onFeedback('accept')}>
              Bring back
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Home(): React.JSX.Element {
  const setRoute = useUi((state) => state.setRoute)
  const startGoalLesson = useUi((state) => state.startGoalLesson)
  const openTopic = useUi((state) => state.openTopic)
  const dueCount = useUi((state) => state.dueCount)
  const selectedGoalId = useUi((state) => state.activeGoalId)
  const setActiveGoal = useUi((state) => state.setActiveGoal)

  const [snapshot, setSnapshot] = useState<GoalSnapshot | null>(null)
  const [goals, setGoals] = useState<GoalSummary[]>([])
  const [topics, setTopics] = useState<TopicSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyArea, setBusyArea] = useState<string | null>(null)
  const [switching, setSwitching] = useState(false)

  async function refresh(goalId?: string): Promise<void> {
    if (!window.api) {
      setError('The application bridge is unavailable.')
      setLoading(false)
      return
    }

    try {
      const [goalList, topicList] = await Promise.all([
        window.api.goals.list(),
        window.api.topics.list()
      ])
      setGoals(goalList)
      setTopics(topicList)

      const requested = goalId || selectedGoalId
      const chosen = goalList.find((goal) => goal.id === requested)?.id ?? goalList[0]?.id ?? ''
      if (!chosen) {
        setSnapshot(null)
        setError(null)
        return
      }

      const next = await window.api.goals.active(chosen)
      setSnapshot(next)
      if (next) setActiveGoal(next.goal.id)
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
    // The selected goal is set by the goal setup or the switcher.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function switchGoal(goalId: string): Promise<void> {
    if (!window.api || switching || goalId === snapshot?.goal.id) return
    setSwitching(true)
    setError(null)
    try {
      const next = await window.api.goals.active(goalId)
      setSnapshot(next)
      if (next) setActiveGoal(next.goal.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSwitching(false)
    }
  }

  function syncGoalSummary(next: GoalSnapshot): void {
    setGoals((current) =>
      current.map((goal) =>
        goal.id === next.goal.id
          ? {
              ...goal,
              title: next.goal.title,
              description: next.goal.description,
              scope: next.goal.scope,
              areaCount: next.goal.areas.length,
              gapCount: next.gaps.length,
              nextGapTitle: next.nextGap?.title ?? null,
              updatedAt: next.goal.updatedAt
            }
          : goal
      )
    )
  }

  async function feedback(
    area: GoalArea,
    action: 'enough' | 'deeper' | 'ignore' | 'accept'
  ): Promise<void> {
    if (!window.api || !snapshot || busyArea) return
    setBusyArea(area.id)
    setError(null)
    try {
      const next = await window.api.goals.feedback({
        goalId: snapshot.goal.id,
        areaId: area.id,
        action
      })
      setSnapshot(next)
      syncGoalSummary(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusyArea(null)
    }
  }

  async function adjust(
    area: GoalArea,
    patch: { currentLevel?: GoalLevel; targetLevel?: GoalTargetLevel; priority?: GoalPriority }
  ): Promise<void> {
    if (!window.api || !snapshot || busyArea) return
    setBusyArea(area.id)
    setError(null)
    try {
      const next = await window.api.goals.updateArea({ areaId: area.id, patch })
      setSnapshot(next)
      syncGoalSummary(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusyArea(null)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Opening your map…</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
          <p className="font-medium text-red-800">Could not load your map.</p>
          <p className="mt-2 text-sm text-stone-700">{error}</p>
          <Button className="mt-4" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  if (!snapshot) {
    return (
      <div>
        <PageHeader
          eyebrow="Home"
          title="What are you trying to become?"
          description="Cairn maps the goal, compares it with what you already know, and teaches the next gap. No long questionnaire."
        />

        <div className="rounded-2xl border border-line bg-white/60 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              data-testid="home-start-goal"
              onClick={() => setRoute('goal-setup')}
              className="rounded-2xl border border-accent/30 bg-accent/5 p-6 text-left transition hover:border-accent/60 hover:bg-accent/10"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                Start with a goal
              </p>
              <p className="mt-2 font-serif text-2xl leading-snug text-ink">
                Build a map of what to learn next
              </p>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                One sentence and a few taps. The AI asks short questions, proposes a map, and you
                correct it. The map shows the next gap, not a generic course.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setRoute('ask')}
              className="rounded-2xl border border-line bg-white p-6 text-left transition hover:border-stone-300 hover:bg-sand/40"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Just ask
              </p>
              <p className="mt-2 font-serif text-2xl leading-snug text-ink">Ask a question</p>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                A direct answer, no plan and no test. Cairn records the territory as seen, not as
                known.
              </p>
            </button>
          </div>
        </div>

        {topics.length > 0 ? (
          <section className="mt-8">
            <h2 className="font-serif text-xl text-ink">Your lessons</h2>
            <div className="mt-3 space-y-2">
              {topics.map((topic) => (
                <button
                  key={topic.slug}
                  type="button"
                  data-testid="home-topic"
                  onClick={() => openTopic(topic.slug)}
                  className="flex w-full items-center justify-between gap-4 rounded-2xl border border-line bg-white/60 px-5 py-4 text-left transition hover:border-stone-300 hover:bg-white"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">{topic.title}</p>
                    <p className="mt-1 text-xs text-muted">
                      {topic.passedCount} of {topic.stepCount} covered
                    </p>
                  </div>
                  <span className="text-xs text-muted">Open</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-8 rounded-2xl border border-line bg-white/50 p-6">
          <h2 className="font-serif text-xl text-ink">How it works</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              ['1. Map', 'Name a goal. The AI asks a few questions and proposes the areas and gaps.'],
              ['2. Correct', 'Mark areas enough, go deeper, or set them aside. The map is yours.'],
              ['3. Learn', 'Take a short path for the top gap. Checking is optional.']
            ].map(([title, text]) => (
              <div key={title}>
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const { goal, gaps, nextGap, mastery, lessons } = snapshot
  const linkedSlugs = new Set(lessons.map((topic) => topic.slug))
  const otherTopics = topics.filter((topic) => !linkedSlugs.has(topic.slug))
  const enough = goal.areas.filter((area) => area.status === 'enough').length
  const ignored = goal.areas.filter((area) => area.status === 'ignored').length
  const active = goal.areas.filter((area) => area.status === 'active').length
  const existingLessonFor = (areaId: string): TopicSummary | undefined =>
    lessons.find((topic) => topic.areaId === areaId && topic.passedCount < topic.stepCount)
  const nextLesson = nextGap ? existingLessonFor(nextGap.id) : undefined

  return (
    <div>
      <PageHeader
        eyebrow="Your goals"
        title={goal.title}
        description={goal.description}
      >
        <div className="flex flex-wrap items-center gap-2">
          {goals.map((item) => {
            const selected = item.id === goal.id
            return (
              <button
                key={item.id}
                type="button"
                data-testid="goal-switch"
                title={
                  item.nextGapTitle
                    ? `${item.title} · next: ${item.nextGapTitle}`
                    : item.title
                }
                onClick={() => void switchGoal(item.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                  selected
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-white text-stone-700 hover:border-stone-300 hover:bg-sand/50'
                }`}
              >
                <span className="max-w-[200px] truncate">{item.title}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    selected ? 'bg-white/15 text-white' : 'bg-sand text-stone-500'
                  }`}
                >
                  {item.gapCount}
                </span>
              </button>
            )
          })}
          <Button type="button" variant="primary" onClick={() => setRoute('ask')}>
            Ask a question
          </Button>
          <Button type="button" data-testid="home-new-goal" onClick={() => setRoute('goal-setup')}>
            New goal
          </Button>
        </div>
      </PageHeader>

      <div className="mb-4">
        <SourcesList sources={goal.sources} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <button type="button" className="h-full text-left" onClick={() => setRoute('review')}>
          <Stat
            label="Ready for review"
            value={String(dueCount)}
            note={dueCount > 0 ? 'Keep it fresh' : 'Nothing due'}
          />
        </button>
        <Stat
          label="Proven"
          value={String(mastery.proven)}
          note="Capabilities you have demonstrated"
        />
        <Stat label="Active areas" value={String(active)} note={`${enough} enough · ${ignored} set aside`} />
      </div>

      {nextGap ? (
        <section className="mt-8 rounded-2xl border border-accent/30 bg-accent/5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-3xl flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                Next gap
              </p>
              <h2 className="mt-1 font-serif text-2xl leading-snug text-ink">{nextGap.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-700">{nextGap.why}</p>
              <p className="mt-3 text-xs text-muted">
                You are at <strong className="text-stone-700">{levelLabel(nextGap.currentLevel)}</strong>;
                the target is <strong className="text-stone-700">{levelLabel(nextGap.targetLevel)}</strong>.
                This is a {priorityLabel(nextGap.priority).toLowerCase()} gap.{' '}
                {enough > 0
                  ? `${enough} area${enough === 1 ? '' : 's'} marked enough ${
                      enough === 1 ? 'is' : 'are'
                    } not in the way.`
                  : ''}
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              data-testid="start-next-gap"
              className="shrink-0"
              onClick={() =>
                nextLesson
                  ? openTopic(nextLesson.slug)
                  : startGoalLesson(goal.id, nextGap.id, nextGap.title)
              }
            >
              {nextLesson ? 'Continue this lesson' : 'Start this lesson'}
            </Button>
          </div>
        </section>
      ) : (
        <section className="mt-8 rounded-2xl border border-line bg-white/60 p-6">
          <p className="font-serif text-xl text-ink">No active gaps</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Everything is either covered or set aside. Add another area, go deeper on one, or
            start a new goal.
          </p>
          <Button className="mt-4" type="button" onClick={() => setRoute('goal-setup')}>
            New goal
          </Button>
        </section>
      )}

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl text-ink">The map</h2>
            <p className="mt-1 text-sm text-muted">
              Enough means it will not be suggested again. Go deeper raises the target. Set aside
              removes it from the path.
            </p>
          </div>
          <p className="text-xs text-muted">{gaps.length} active gaps</p>
        </div>

        <div className="mt-4 space-y-3">
          {goal.areas.map((area) => {
            const areaLesson = existingLessonFor(area.id)
            return (
              <AreaRow
                key={area.id}
                area={area}
                isNext={nextGap?.id === area.id}
                startLabel={areaLesson ? 'Continue' : 'Start lesson'}
                onFeedback={(action) => void feedback(area, action)}
                onStart={() =>
                  areaLesson
                    ? openTopic(areaLesson.slug)
                    : startGoalLesson(goal.id, area.id, area.title)
                }
                onAdjust={(patch) => void adjust(area, patch)}
              />
            )
          })}
        </div>
      </section>

      {lessons.length > 0 ? (
        <section className="mt-8">
          <h2 className="font-serif text-xl text-ink">Lessons in this goal</h2>
          <div className="mt-3 space-y-2">
            {lessons.map((topic) => (
              <button
                key={topic.slug}
                type="button"
                onClick={() => openTopic(topic.slug)}
                className="flex w-full items-center justify-between gap-4 rounded-2xl border border-line bg-white/60 px-5 py-4 text-left transition hover:border-stone-300 hover:bg-white"
              >
                <div>
                  <p className="text-sm font-medium text-ink">{topic.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {topic.passedCount} of {topic.stepCount} covered
                  </p>
                </div>
                <span className="text-xs text-muted">Open</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {otherTopics.length > 0 ? (
        <section className="mt-8">
          <h2 className="font-serif text-xl text-ink">Other lessons</h2>
          <div className="mt-3 space-y-2">
            {otherTopics.map((topic) => (
              <button
                key={topic.slug}
                type="button"
                onClick={() => openTopic(topic.slug)}
                className="flex w-full items-center justify-between gap-4 rounded-2xl border border-line bg-white/60 px-5 py-4 text-left transition hover:border-stone-300 hover:bg-white"
              >
                <div>
                  <p className="text-sm font-medium text-ink">{topic.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {topic.passedCount} of {topic.stepCount} covered
                  </p>
                </div>
                <span className="text-xs text-muted">Open</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {busyArea ? <p className="mt-4 text-sm text-muted">Updating the map…</p> : null}
    </div>
  )
}

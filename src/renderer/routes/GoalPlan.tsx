import { useEffect, useState } from 'react'
import type {
  GoalArea,
  PlanResult,
  PlanStepDraft,
  SearchSource
} from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { SourcesList } from '../components/SourcesList'
import { Button } from '../components/ui'
import { useUi } from '../lib/ui'

function levelLabel(level: string): string {
  if (level === 'none') return 'Not started'
  if (level === 'aware') return 'Aware'
  if (level === 'working') return 'Working'
  return 'Deep'
}

function StepCard({ step, index }: { step: PlanStepDraft; index: number }): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <div className="rounded-2xl border border-line bg-white/60 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-paper">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-ink">{step.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-stone-600">{step.capability.label}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="text-xs text-stone-500 underline hover:text-ink"
        >
          {open ? 'Hide' : 'Details'}
        </button>
      </div>

      {open ? (
        <div className="mt-4 rounded-xl border border-line bg-sand/30 p-4 text-sm text-stone-700">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
            Optional check
          </p>
          <p className="mt-1 leading-relaxed">{step.test.prompt}</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-stone-600">
            {step.test.rubric.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export default function GoalPlan(): React.JSX.Element {
  const goalId = useUi((state) => state.activeGoalId)
  const areaId = useUi((state) => state.activeAreaId)
  const title = useUi((state) => state.goalPlanTitle)
  const storedPlan = useUi((state) => state.goalPlan)
  const storedArea = useUi((state) => state.goalPlanArea)
  const storedSources = useUi((state) => state.goalPlanSources)
  const setGoalPlan = useUi((state) => state.setGoalPlan)
  const setRoute = useUi((state) => state.setRoute)
  const openTopic = useUi((state) => state.openTopic)
  const clearGoalPlan = useUi((state) => state.clearGoalPlan)

  const [plan, setPlan] = useState<PlanResult | null>(storedPlan)
  const [area, setArea] = useState<GoalArea | null>(storedArea)
  const [sources, setSources] = useState<SearchSource[]>(storedSources)
  const [loading, setLoading] = useState(!storedPlan)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (storedPlan || !window.api || !goalId || !areaId) {
      setLoading(false)
      return
    }

    let cancelled = false
    void (async () => {
      try {
        const response = await window.api.goals.plan({ goalId, areaId })
        if (cancelled) return
        if (response.ok) {
          setPlan(response.plan)
          setArea(response.area)
          setSources(response.sources)
          setGoalPlan(response.plan, response.area, response.sources)
        } else {
          setError(response.error.message)
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [goalId, areaId, storedPlan, setGoalPlan])

  async function start(): Promise<void> {
    if (!window.api || !plan || !area || saving) return
    setSaving(true)
    setSaveError(null)

    try {
      const response = await window.api.goals.savePlan({
        goalId,
        areaId,
        title: title || area.title,
        steps: plan.steps,
        sessionMinutes: 30,
        sources
      })

      if (response.ok) {
        clearGoalPlan()
        openTopic(response.topic.slug)
      } else {
        setSaveError(response.error)
      }
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSaving(false)
    }
  }

  if (!goalId || !areaId) {
    return (
      <div>
        <PageHeader eyebrow="Path" title="Choose an area first" />
        <Button type="button" onClick={() => setRoute('home')}>
          Back to your map
        </Button>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Building a short path for this gap…</p>
          </div>
        </div>
      </div>
    )
  }

  if (error || !plan || !area) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
          <p className="font-medium text-red-800">Could not build the path.</p>
          <p className="mt-2 text-sm text-stone-700">{error ?? 'The plan is empty.'}</p>
          <div className="mt-4 flex gap-2">
            <Button type="button" onClick={() => setRoute('home')}>
              Back to your map
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="Path"
        title={title || area.title}
        description={`${plan.steps.length} short lessons. ${area.why}`}
      >
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="primary" data-testid="goal-plan-start" disabled={saving} onClick={() => void start()}>
            {saving ? 'Saving…' : 'Start lesson 1'}
          </Button>
          <Button type="button" onClick={() => setRoute('home')}>
            Back to map
          </Button>
        </div>
      </PageHeader>

      <div className="mb-5 rounded-2xl border border-line bg-sand/40 p-4 text-sm leading-relaxed text-stone-700">
        Current <strong>{levelLabel(area.currentLevel)}</strong> → target{' '}
        <strong>{levelLabel(area.targetLevel)}</strong>. Each step ends with an optional check. You
        can mark a lesson as seen and keep moving.
      </div>

      <div className="mb-5">
        <SourcesList sources={sources} showEmpty />
      </div>

      <div className="space-y-3">
        {plan.steps.map((step, index) => (
          <StepCard key={step.capability.id} step={step} index={index} />
        ))}
      </div>

      {saveError ? <p className="mt-4 text-sm text-red-700">{saveError}</p> : null}

      <div className="sticky bottom-0 mt-6 border-t border-line bg-paper/95 py-4 backdrop-blur">
        <Button type="button" variant="primary" disabled={saving} onClick={() => void start()}>
          {saving ? 'Saving…' : 'Save and start'}
        </Button>
      </div>
    </div>
  )
}

import { useState } from 'react'
import type { PlanCapability, PlanTest, PlanStepDraft } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction
  if (target < 0 || target >= items.length) return items

  const next = [...items]
  const current = next[index]
  next[index] = next[target]
  next[target] = current
  return next
}

export default function Plan(): React.JSX.Element {
  const plan = useUi((state) => state.plan)
  const brief = useUi((state) => state.brief)
  const savedTopic = useUi((state) => state.savedTopic)
  const saveWarnings = useUi((state) => state.saveWarnings)
  const setPlan = useUi((state) => state.setPlan)
  const setSaved = useUi((state) => state.setSaved)
  const setRoute = useUi((state) => state.setRoute)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (savedTopic) {
    return (
      <div>
        <PageHeader
          eyebrow="Saved"
          title="Your plan is ready"
          description={`${savedTopic.stepCount} steps saved for “${savedTopic.title}”.`}
        />
        <div
          data-testid="saved-plan"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6"
        >
          <p className="text-sm leading-relaxed text-stone-700">
            The topic, capabilities, and tests are now in the database. The lesson loop arrives in
            Phase 3.
          </p>

          {saveWarnings.length > 0 ? (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800">
                Notes
              </p>
              <ul className="mt-2 space-y-1 text-sm text-amber-900">
                {saveWarnings.map((warning) => (
                  <li key={warning}>• {warning}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="primary"
              data-testid="go-learn"
              onClick={() => setRoute('learn')}
            >
              Go to Learn
            </Button>
            <Button type="button" onClick={() => setRoute('home')}>
              Back to Home
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!plan || !brief) {
    return (
      <div>
        <PageHeader
          eyebrow="Plan"
          title="No plan yet"
          description="Start with a topic on Home. Cairn will ask three questions, then draft the steps."
        />
        <Button type="button" variant="primary" onClick={() => setRoute('home')}>
          Back to Home
        </Button>
      </div>
    )
  }

  const steps = plan.steps

  function replaceStep(index: number, next: PlanStepDraft): void {
    setPlan({ steps: steps.map((step, position) => (position === index ? next : step)) })
  }

  function patchCapability(index: number, patch: Partial<PlanCapability>): void {
    const step = steps[index]
    replaceStep(index, { ...step, capability: { ...step.capability, ...patch } })
  }

  function patchTest(index: number, patch: Partial<PlanTest>): void {
    const step = steps[index]
    replaceStep(index, { ...step, test: { ...step.test, ...patch } })
  }

  const invalid = steps.some(
    (step) =>
      !step.title.trim() ||
      !step.capability.label.trim() ||
      !step.test.prompt.trim() ||
      step.test.rubric.filter((point) => point.trim()).length === 0
  )

  async function save(): Promise<void> {
    if (!plan || !brief) return

    setSaving(true)
    setError(null)

    const cleaned = plan.steps.map((step) => ({
      ...step,
      title: step.title.trim(),
      capability: {
        ...step.capability,
        label: step.capability.label.trim(),
        prereqs: step.capability.prereqs.filter(Boolean),
        related: step.capability.related.filter(Boolean)
      },
      test: {
        ...step.test,
        prompt: step.test.prompt.trim(),
        rubric: step.test.rubric.map((point) => point.trim()).filter(Boolean)
      }
    }))

    try {
      const response = await window.api.topics.savePlan({ brief, steps: cleaned })
      if (response.ok) {
        setSaved(response.topic, response.warnings)
      } else {
        setError(response.error)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Plan"
        title={brief.topicTitle}
        description={`${brief.destination.label} · ${steps.length} steps · about ${brief.sessionMinutes} minutes`}
      />

      <div
        data-testid="plan-assumption"
        className="mb-6 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-sand/40 px-4 py-3 text-sm leading-relaxed text-stone-700"
      >
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            Assumption
          </span>
          <p className="mt-1">{brief.assumptions}</p>
        </div>
        <button
          type="button"
          data-testid="edit-assumption"
          onClick={() => setRoute('intake')}
          className="text-xs text-stone-500 underline hover:text-ink"
        >
          Edit
        </button>
      </div>

      <div className="space-y-4">
        {steps.map((step, index) => (
          <div
            key={step.capability.id}
            data-testid="plan-step"
            className="rounded-2xl border border-line bg-white/60 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-paper">
                  Step {index + 1}
                </span>
                <span className="font-mono text-[11px] text-muted">{step.capability.id}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Move step up"
                  onClick={() => setPlan({ steps: moveItem(steps, index, -1) })}
                  disabled={index === 0}
                  className="h-8 w-8 rounded-lg border border-line bg-white text-sm text-stone-600 transition hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move step down"
                  onClick={() => setPlan({ steps: moveItem(steps, index, 1) })}
                  disabled={index === steps.length - 1}
                  className="h-8 w-8 rounded-lg border border-line bg-white text-sm text-stone-600 transition hover:bg-sand disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Remove step"
                  onClick={() => setPlan({ steps: steps.filter((_, position) => position !== index) })}
                  disabled={steps.length <= 1}
                  className="h-8 w-8 rounded-lg border border-line bg-white text-sm text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-4">
              <label className="block">
                <span className="text-[13px] font-medium text-ink">Step title</span>
                <input
                  value={step.title}
                  onChange={(event) =>
                    replaceStep(index, { ...step, title: event.target.value })
                  }
                  className={`${inputClass} mt-2`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink">What you can do after this</span>
                <input
                  value={step.capability.label}
                  onChange={(event) => patchCapability(index, { label: event.target.value })}
                  className={`${inputClass} mt-2`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink">Test question</span>
                <textarea
                  rows={3}
                  value={step.test.prompt}
                  onChange={(event) => patchTest(index, { prompt: event.target.value })}
                  className={`${inputClass} mt-2 resize-y`}
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-medium text-ink">
                  Rubric <span className="font-normal text-muted">(one point per line)</span>
                </span>
                <textarea
                  rows={4}
                  value={step.test.rubric.join('\n')}
                  onChange={(event) => patchTest(index, { rubric: event.target.value.split('\n') })}
                  className={`${inputClass} mt-2 resize-y font-mono text-xs`}
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <div className="sticky bottom-0 z-10 -mx-8 mt-8 border-t border-line bg-paper/95 px-8 py-4 backdrop-blur lg:-mx-12 lg:px-12">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="primary"
            data-testid="save-plan"
            disabled={saving || invalid}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save and start'}
          </Button>
          <Button type="button" onClick={() => setRoute('intake')}>
            Back to questions
          </Button>
          {invalid ? (
            <span className="text-sm text-amber-700">
              Every step needs a title, a capability, a test, and at least one rubric point.
            </span>
          ) : null}
          {error ? <span className="text-sm text-red-700">{error}</span> : null}
        </div>
      </div>
    </div>
  )
}

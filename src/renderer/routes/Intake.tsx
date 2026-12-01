import { useEffect, useRef, useState } from 'react'
import type { AiError, ImpliedDepth, IntakeAnswer } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { Button, inputClass } from '../components/ui'
import { CUSTOM_DESTINATION_ID, useUi } from '../lib/ui'

type Status = 'loading' | 'ready' | 'error'

function ErrorPanel({
  error,
  onRetry,
  onSettings
}: {
  error: AiError
  onRetry: () => void
  onSettings: () => void
}): React.JSX.Element {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
      <p className="font-medium text-red-800">
        {error.code === 'no_key' ? 'An API key is needed.' : 'That did not work.'}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-stone-700">{error.message}</p>
      {error.detail ? (
        <details className="mt-3 text-xs text-stone-500">
          <summary className="cursor-pointer">Technical detail</summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-white/70 p-3">
            {error.detail}
          </pre>
        </details>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" variant="primary" onClick={onRetry}>
          Try again
        </Button>
        {error.code === 'no_key' ? (
          <Button type="button" onClick={onSettings}>
            Open settings
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export default function Intake(): React.JSX.Element {
  const topic = useUi((state) => state.topic)
  const intake = useUi((state) => state.intake)
  const intakeTopic = useUi((state) => state.intakeTopic)
  const assumption = useUi((state) => state.assumption)
  const assumptionConfirmed = useUi((state) => state.assumptionConfirmed)
  const answers = useUi((state) => state.answers)
  const destinationId = useUi((state) => state.destinationId)
  const customDestination = useUi((state) => state.customDestination)
  const customDestinationDepth = useUi((state) => state.customDestinationDepth)
  const sessionMinutes = useUi((state) => state.sessionMinutes)
  const setIntake = useUi((state) => state.setIntake)
  const setAssumption = useUi((state) => state.setAssumption)
  const setAssumptionConfirmed = useUi((state) => state.setAssumptionConfirmed)
  const setAnswer = useUi((state) => state.setAnswer)
  const setDestination = useUi((state) => state.setDestination)
  const setCustomDestination = useUi((state) => state.setCustomDestination)
  const setCustomDestinationDepth = useUi((state) => state.setCustomDestinationDepth)
  const setSessionMinutes = useUi((state) => state.setSessionMinutes)
  const setPlan = useUi((state) => state.setPlan)
  const setBrief = useUi((state) => state.setBrief)
  const setRoute = useUi((state) => state.setRoute)

  const [status, setStatus] = useState<Status>(
    intake && intakeTopic === topic ? 'ready' : 'loading'
  )
  const [error, setError] = useState<AiError | null>(null)
  const [building, setBuilding] = useState(false)
  const [buildError, setBuildError] = useState<AiError | null>(null)
  const requested = useRef(false)

  async function loadIntake(): Promise<void> {
    if (!window.api) {
      setError({ code: 'unknown', message: 'The application bridge is unavailable.' })
      setStatus('error')
      return
    }

    setStatus('loading')
    setError(null)
    setBuildError(null)

    try {
      const [response, settings] = await Promise.all([
        window.api.ai.intake(topic),
        window.api.settings.get()
      ])

      if (response.ok) {
        setIntake(response.intake)
        setSessionMinutes(settings.defaultSessionMinutes)
        setStatus('ready')
      } else {
        setError(response.error)
        setStatus('error')
      }
    } catch (caught) {
      setError({
        code: 'unknown',
        message: caught instanceof Error ? caught.message : String(caught)
      })
      setStatus('error')
    }
  }

  useEffect(() => {
    if (intake && intakeTopic === topic) {
      setStatus('ready')
      return
    }
    if (requested.current) return
    requested.current = true
    void loadIntake()
    // The request is intentionally tied to the mount of this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const generatedDestination =
    intake?.destinationOptions.find((option) => option.id === destinationId) ?? null
  const customDestinationLabel = customDestination.trim()
  const destination =
    destinationId === CUSTOM_DESTINATION_ID
      ? customDestinationLabel.length >= 3
        ? {
            id: CUSTOM_DESTINATION_ID,
            label: customDestinationLabel,
            impliedDepth: customDestinationDepth
          }
        : null
      : generatedDestination
  const allAnswered = Boolean(
    intake && intake.questions.every((question) => (answers[question.id] ?? '').trim().length > 0)
  )
  const canBuild = Boolean(
    intake &&
      destination &&
      assumptionConfirmed &&
      assumption.trim().length >= 3 &&
      allAnswered &&
      sessionMinutes >= 5 &&
      !building
  )

  async function buildPlan(): Promise<void> {
    if (!intake || !destination || !assumptionConfirmed) return

    setBuilding(true)
    setBuildError(null)

    const answerList: IntakeAnswer[] = intake.questions.map((question) => ({
      questionId: question.id,
      question: question.text,
      answer: answers[question.id] ?? ''
    }))
    const confirmedIntake = { ...intake, assumptions: assumption.trim() }

    try {
      const response = await window.api.ai.plan({
        topic,
        intake: confirmedIntake,
        destination,
        answers: answerList,
        sessionMinutes
      })

      if (response.ok) {
        setPlan(response.plan)
        setBrief({
          request: topic,
          topicTitle: intake.topicTitle,
          destination,
          answers: answerList,
          sessionMinutes,
          assumptions: assumption.trim(),
          intake: confirmedIntake
        })
        setRoute('plan')
      } else {
        setBuildError(response.error)
      }
    } catch (caught) {
      setBuildError({
        code: 'unknown',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    } finally {
      setBuilding(false)
    }
  }

  if (!topic) {
    return (
      <div>
        <PageHeader eyebrow="Intake" title="Start with a topic" />
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <p className="text-sm text-muted">Go back to Home and name something you want to learn.</p>
          <Button className="mt-4" variant="primary" onClick={() => setRoute('home')}>
            Back to Home
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="Intake"
        title="Three quick questions"
        description={
          intake
            ? `About “${intake.topicTitle}”. Check the assumption, answer these, pick a destination, and Cairn will build the steps.`
            : 'Cairn is reading your request and choosing the right questions.'
        }
      />

      {status === 'loading' ? (
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Reading your request and choosing the right questions…</p>
          </div>
          <div className="mt-6 space-y-3">
            <div className="h-3 w-2/3 animate-pulse rounded bg-sand" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-sand" />
            <div className="h-3 w-3/5 animate-pulse rounded bg-sand" />
          </div>
        </div>
      ) : null}

      {status === 'error' && error ? (
        <ErrorPanel
          error={error}
          onRetry={() => {
            requested.current = true
            void loadIntake()
          }}
          onSettings={() => setRoute('settings')}
        />
      ) : null}

      {status === 'ready' && intake ? (
        <div className="space-y-6">
          <section
            data-testid="assumption-card"
            className="rounded-2xl border border-line bg-sand/40 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                  First, check the assumption
                </p>
                <p className="mt-1 text-sm leading-relaxed text-stone-700">
                  Cairn will build the plan from this. If it is wrong, edit it before continuing.
                </p>
              </div>
              {assumption !== intake.assumptions ? (
                <button
                  type="button"
                  onClick={() => setAssumption(intake.assumptions)}
                  className="text-xs text-stone-500 underline hover:text-ink"
                >
                  Reset
                </button>
              ) : null}
            </div>

            <textarea
              data-testid="intake-assumption"
              aria-label="Assumption"
              rows={2}
              maxLength={300}
              value={assumption}
              onChange={(event) => setAssumption(event.target.value)}
              className={`${inputClass} mt-3 resize-y`}
            />

            <label className="mt-3 flex items-start gap-2.5 text-sm text-stone-700">
              <input
                data-testid="assumption-confirm"
                type="checkbox"
                checked={assumptionConfirmed}
                disabled={assumption.trim().length < 3}
                onChange={(event) => setAssumptionConfirmed(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line accent-accent"
              />
              <span>This is right enough to build the plan on.</span>
            </label>
          </section>

          <section>
            <h2 className="text-[13px] font-medium text-ink">Where do you want to end up?</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {intake.destinationOptions.map((option) => {
                const selected = option.id === destinationId
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid="destination-option"
                    aria-pressed={selected}
                    onClick={() => setDestination(option.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selected
                        ? 'border-accent bg-white ring-2 ring-accent/15'
                        : 'border-line bg-white/60 hover:border-stone-300'
                    }`}
                  >
                    <span className="block text-sm font-medium leading-snug text-ink">
                      {option.label}
                    </span>
                    <span className="mt-2 inline-block rounded-full bg-sand px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-muted">
                      {option.impliedDepth}
                    </span>
                  </button>
                )
              })}

              <div
                data-testid="destination-custom"
                className={`rounded-2xl border p-4 transition sm:col-span-3 ${
                  destinationId === CUSTOM_DESTINATION_ID
                    ? 'border-accent bg-white ring-2 ring-accent/15'
                    : 'border-line bg-white/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium leading-snug text-ink">
                    Or write your own destination
                  </span>
                  {destinationId === CUSTOM_DESTINATION_ID ? (
                    <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-accent">
                      Selected
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    data-testid="custom-destination"
                    aria-label="Your own destination"
                    value={customDestination}
                    maxLength={160}
                    onChange={(event) => setCustomDestination(event.target.value)}
                    onFocus={() => {
                      if (customDestination.trim().length >= 3) {
                        setDestination(CUSTOM_DESTINATION_ID)
                      }
                    }}
                    placeholder="e.g. Defend one chapter of my thesis on …"
                    className={`${inputClass} flex-1`}
                  />
                  <select
                    data-testid="custom-destination-depth"
                    aria-label="Destination depth"
                    value={customDestinationDepth}
                    onChange={(event) =>
                      setCustomDestinationDepth(event.target.value as ImpliedDepth)
                    }
                    className={`${inputClass} sm:w-40`}
                  >
                    <option value="overview">Overview</option>
                    <option value="working">Working</option>
                    <option value="deep">Deep</option>
                  </select>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  Cairn will plan toward this instead of the suggestions above. Keep it concrete and
                  testable.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            {intake.questions.map((question) => {
              const value = answers[question.id] ?? ''
              const isOption = question.options.includes(value)

              return (
                <div
                  key={question.id}
                  data-testid="intake-question"
                  className="rounded-2xl border border-line bg-white/60 p-5"
                >
                  <p className="text-sm font-medium text-ink">{question.text}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {question.options.map((option) => {
                      const selected = value === option
                      return (
                        <button
                          key={option}
                          type="button"
                          data-testid="question-option"
                          aria-pressed={selected}
                          onClick={() => setAnswer(question.id, option)}
                          className={`rounded-full border px-3 py-1.5 text-sm transition ${
                            selected
                              ? 'border-accent bg-accent text-white'
                              : 'border-line bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          {option}
                        </button>
                      )
                    })}
                  </div>
                  <input
                    value={isOption ? '' : value}
                    onChange={(event) => setAnswer(question.id, event.target.value)}
                    placeholder="Or write your own answer"
                    className={`${inputClass} mt-3`}
                  />
                </div>
              )
            })}
          </section>

          <div className="flex flex-wrap items-end gap-4">
            <label className="block">
              <span className="text-[13px] font-medium text-ink">Time for this session</span>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={sessionMinutes}
                  onChange={(event) => setSessionMinutes(Number(event.target.value))}
                  className={`${inputClass} w-24`}
                />
                <span className="text-sm text-muted">minutes</span>
              </div>
            </label>
            <p className="pb-3 text-xs text-muted">
              This sets the depth of the plan. You can go further later.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <Button
              type="button"
              variant="primary"
              data-testid="build-plan"
              disabled={!canBuild}
              onClick={() => void buildPlan()}
            >
              {building ? 'Building your plan…' : 'Build my plan'}
            </Button>
            {!allAnswered ? (
              <span className="text-sm text-muted">Answer all three questions to continue.</span>
            ) : !assumptionConfirmed ? (
              <span className="text-sm text-muted">
                Confirm the assumption at the top to continue.
              </span>
            ) : !destination ? (
              <span className="text-sm text-muted">
                Choose a destination, or finish writing your own.
              </span>
            ) : null}
          </div>

          {buildError ? (
            <ErrorPanel
              error={buildError}
              onRetry={() => void buildPlan()}
              onSettings={() => setRoute('settings')}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

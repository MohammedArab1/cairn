import { useEffect, useState } from 'react'
import type {
  AiError,
  GoalAnswer,
  GoalIntakeQuestion,
  GoalIntakeResult,
  GoalLevel,
  GoalMapAreaDraft,
  GoalPriority,
  GoalScope,
  GoalTargetLevel,
  SearchSource
} from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { SourcesList } from '../components/SourcesList'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

const DRAFT_KEY = 'cairn.goal-draft'

interface GoalDraft {
  goal: string
  stage: 'goal' | 'questions' | 'map'
  intake: GoalIntakeResult | null
  answers: Record<string, string[]>
  intakeSources: SearchSource[]
  mapSources: SearchSource[]
  areas: GoalMapAreaDraft[]
  goalTitle: string
  scope: GoalScope
  assumptions: string
}

function readDraft(): GoalDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<GoalDraft>
    if (typeof parsed.goal !== 'string') return null

    const intake =
      parsed.intake &&
      typeof parsed.intake === 'object' &&
      Array.isArray(parsed.intake.questions)
        ? parsed.intake
        : null

    const answers =
      parsed.answers && typeof parsed.answers === 'object' && !Array.isArray(parsed.answers)
        ? parsed.answers
        : {}

    return {
      goal: parsed.goal,
      stage:
        parsed.stage === 'map' || parsed.stage === 'questions' ? parsed.stage : 'goal',
      intake,
      answers,
      intakeSources: Array.isArray(parsed.intakeSources) ? parsed.intakeSources : [],
      mapSources: Array.isArray(parsed.mapSources) ? parsed.mapSources : [],
      areas: Array.isArray(parsed.areas) ? parsed.areas : [],
      goalTitle: parsed.goalTitle ?? '',
      scope: parsed.scope === 'broad' ? 'broad' : 'focused',
      assumptions: parsed.assumptions ?? ''
    }
  } catch {
    return null
  }
}

function clearDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // Draft persistence is a convenience, not a requirement.
  }
}

function mergeSources(...lists: SearchSource[][]): SearchSource[] {
  const seen = new Set<string>()
  const merged: SearchSource[] = []
  for (const source of lists.flat()) {
    if (seen.has(source.url)) continue
    seen.add(source.url)
    merged.push(source)
  }
  return merged
}

function OptionChip({
  active,
  onClick,
  children,
  testId = 'goal-option'
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  testId?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={`max-w-full break-words rounded-full border px-3 py-1.5 text-left text-sm transition ${
        active
          ? 'border-accent bg-accent text-white'
          : 'border-line bg-white text-stone-700 hover:border-stone-300 hover:bg-sand/50'
      }`}
    >
      {children}
    </button>
  )
}

function CustomAnswerInput({
  question,
  selected,
  onAdd
}: {
  question: GoalIntakeQuestion
  selected: string[]
  onAdd: (answer: string) => void
}): React.JSX.Element {
  const [value, setValue] = useState('')
  const maxReached = question.kind === 'multi' && selected.length >= 8

  function submit(event: React.FormEvent): void {
    event.preventDefault()
    const answer = value.trim()
    if (!answer || maxReached) return
    onAdd(answer)
    setValue('')
  }

  return (
    <div className="mt-3">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={240}
          data-testid="goal-custom-input"
          aria-label={`Your own answer for: ${question.text}`}
          placeholder="Add your own answer"
          disabled={maxReached}
          className={`${inputClass} flex-1`}
        />
        <Button
          type="submit"
          data-testid="goal-custom-add"
          disabled={!value.trim() || maxReached}
        >
          Add
        </Button>
      </form>
      {maxReached ? (
        <p className="mt-1 text-xs text-muted">Remove one selection to add another answer.</p>
      ) : null}
    </div>
  )
}

function ErrorPanel({
  error,
  onSettings
}: {
  error: AiError
  onSettings: () => void
}): React.JSX.Element {
  return (
    <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
      <p className="font-medium">
        {error.code === 'no_key'
          ? 'An API key is needed to continue.'
          : 'That request did not work.'}
      </p>
      <p className="mt-1">{error.message}</p>
      <div className="mt-3 flex gap-2">
        <Button type="button" onClick={onSettings}>
          Open settings
        </Button>
      </div>
    </div>
  )
}

export default function GoalSetup(): React.JSX.Element {
  const setRoute = useUi((state) => state.setRoute)
  const setActiveGoal = useUi((state) => state.setActiveGoal)
  const [draft] = useState<GoalDraft | null>(() => readDraft())

  const [goal, setGoal] = useState(draft?.goal ?? '')
  const [stage, setStage] = useState<'goal' | 'questions' | 'map'>(draft?.stage ?? 'goal')
  const [intake, setIntake] = useState<GoalIntakeResult | null>(draft?.intake ?? null)
  const [answers, setAnswers] = useState<Record<string, string[]>>(draft?.answers ?? {})
  const [intakeSources, setIntakeSources] = useState<SearchSource[]>(
    draft?.intakeSources ?? []
  )
  const [mapSources, setMapSources] = useState<SearchSource[]>(draft?.mapSources ?? [])

  const [asking, setAsking] = useState(false)
  const [building, setBuilding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<AiError | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [areas, setAreas] = useState<GoalMapAreaDraft[]>(draft?.areas ?? [])
  const [goalTitle, setGoalTitle] = useState(draft?.goalTitle ?? '')
  const [scope, setScope] = useState<GoalScope>(draft?.scope ?? 'focused')
  const [assumptions, setAssumptions] = useState(draft?.assumptions ?? '')

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          goal,
          stage,
          intake,
          answers,
          intakeSources,
          mapSources,
          areas,
          goalTitle,
          scope,
          assumptions
        } satisfies GoalDraft)
      )
    } catch {
      // Draft persistence is a convenience, not a requirement.
    }
  }, [
    goal,
    stage,
    intake,
    answers,
    intakeSources,
    mapSources,
    areas,
    goalTitle,
    scope,
    assumptions
  ])

  async function askQuestions(): Promise<void> {
    if (!window.api || goal.trim().length < 8 || asking) return
    setAsking(true)
    setError(null)

    try {
      const response = await window.api.goals.questions({ goal: goal.trim() })
      if (!response.ok) {
        setError(response.error)
        return
      }
      setIntake(response.intake)
      setIntakeSources(response.sources)
      setMapSources([])
      setAnswers({})
      setStage('questions')
    } catch (caught) {
      setError({
        code: 'unknown',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    } finally {
      setAsking(false)
    }
  }

  function selectAnswer(question: GoalIntakeQuestion, option: string): void {
    setAnswers((current) => {
      const existing = current[question.id] ?? []
      if (question.kind === 'single') {
        return { ...current, [question.id]: [option] }
      }

      const next = existing.includes(option)
        ? existing.filter((item) => item !== option)
        : [...existing, option]
      return { ...current, [question.id]: next }
    })
  }

  function addCustomAnswer(question: GoalIntakeQuestion, value: string): void {
    const answer = value.replace(/\s+/g, ' ').trim().slice(0, 240)
    if (!answer) return

    setAnswers((current) => {
      const existing = current[question.id] ?? []
      if (question.kind === 'single') {
        return { ...current, [question.id]: [answer] }
      }

      if (
        existing.length >= 8 ||
        existing.some((item) => item.toLowerCase() === answer.toLowerCase())
      ) {
        return current
      }

      return { ...current, [question.id]: [...existing, answer] }
    })
  }

  const allAnswered =
    intake?.questions.every((question) => (answers[question.id]?.length ?? 0) > 0) ?? false

  async function buildMap(): Promise<void> {
    if (!window.api || !intake || !allAnswered || building) return
    setBuilding(true)
    setError(null)

    try {
      const answerList: GoalAnswer[] = intake.questions.map((question) => ({
        questionId: question.id,
        question: question.text,
        answers: answers[question.id] ?? []
      }))

      const response = await window.api.goals.generateMap({
        goal: goal.trim(),
        answers: answerList
      })

      if (!response.ok) {
        setError(response.error)
        return
      }

      setAreas(response.map.areas)
      setGoalTitle(response.map.goalTitle)
      setScope(response.map.scope)
      setAssumptions(response.map.assumptions)
      setMapSources(response.sources)
      setStage('map')
    } catch (caught) {
      setError({
        code: 'unknown',
        message: caught instanceof Error ? caught.message : String(caught)
      })
    } finally {
      setBuilding(false)
    }
  }

  function patchArea(index: number, patch: Partial<GoalMapAreaDraft>): void {
    setAreas((current) =>
      current.map((area, position) => (position === index ? { ...area, ...patch } : area))
    )
  }

  function addArea(): void {
    setAreas((current) => [
      ...current,
      {
        id: `custom-${Date.now().toString(36)}`,
        title: 'Another area',
        why: 'Add why this matters for your goal.',
        targetLevel: 'working',
        currentLevel: 'none',
        priority: 'medium'
      }
    ])
  }

  async function saveMap(): Promise<void> {
    if (!window.api || saving || !goalTitle.trim() || areas.length === 0) return
    setSaving(true)
    setSaveError(null)

    try {
      const snapshot = await window.api.goals.create({
        title: goalTitle.trim(),
        description: goal.trim(),
        scope,
        areas: areas.map((area) => ({
          ...area,
          title: area.title.trim(),
          why: area.why.trim()
        })),
        sources: mergeSources(intakeSources, mapSources)
      })
      clearDraft()
      setActiveGoal(snapshot.goal.id)
      setRoute('home')
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSaving(false)
    }
  }

  function cancel(): void {
    clearDraft()
    setRoute('home')
  }

  if (stage === 'map') {
    return (
      <div>
        <PageHeader
          eyebrow="Your map"
          title="Check the map before saving"
          description="The AI proposed this from your goal and answers. Change anything that is wrong. You are the authority on what you know and what you want."
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              data-testid="goal-save-top"
              disabled={saving || !goalTitle.trim() || areas.length === 0}
              onClick={() => void saveMap()}
            >
              {saving ? 'Saving…' : 'Save map'}
            </Button>
            <Button type="button" onClick={() => setStage('questions')}>
              Back to questions
            </Button>
          </div>
        </PageHeader>

        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white/60 p-5">
            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <label className="block">
                <span className="text-[13px] font-medium text-ink">Goal title</span>
                <input
                  value={goalTitle}
                  onChange={(event) => setGoalTitle(event.target.value)}
                  className={`${inputClass} mt-2`}
                />
              </label>
              <label className="block">
                <span className="text-[13px] font-medium text-ink">Scope</span>
                <select
                  value={scope}
                  onChange={(event) => setScope(event.target.value as GoalScope)}
                  className={`${inputClass} mt-2`}
                >
                  <option value="focused">Focused goal</option>
                  <option value="broad">Broad goal</option>
                </select>
              </label>
            </div>
            <label className="mt-4 block">
              <span className="text-[13px] font-medium text-ink">Assumptions</span>
              <textarea
                rows={2}
                value={assumptions}
                onChange={(event) => setAssumptions(event.target.value)}
                className={`${inputClass} mt-2 resize-y`}
              />
            </label>
          </section>

          <SourcesList sources={mapSources} showEmpty />

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl text-ink">Areas</h2>
                <p className="mt-1 text-sm text-muted">
                  Current is an estimate. Target is what you want for this goal. You can change both.
                </p>
              </div>
              <Button type="button" onClick={addArea}>
                Add area
              </Button>
            </div>

            {areas.map((area, index) => (
              <div
                key={area.id}
                data-testid="goal-draft-area"
                className="rounded-2xl border border-line bg-white/60 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <input
                    value={area.title}
                    onChange={(event) => patchArea(index, { title: event.target.value })}
                    className={`${inputClass} font-medium`}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${area.title}`}
                    onClick={() => setAreas((current) => current.filter((_, i) => i !== index))}
                    className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    ×
                  </button>
                </div>
                <input
                  value={area.why}
                  onChange={(event) => patchArea(index, { why: event.target.value })}
                  placeholder="Why this matters for the goal"
                  className={`${inputClass} mt-2 text-xs`}
                />
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-[10px] uppercase tracking-[0.1em] text-muted">Current</span>
                    <select
                      value={area.currentLevel}
                      onChange={(event) =>
                        patchArea(index, { currentLevel: event.target.value as GoalLevel })
                      }
                      className={`${inputClass} mt-1`}
                    >
                      <option value="none">None</option>
                      <option value="aware">Aware</option>
                      <option value="working">Working</option>
                      <option value="deep">Deep</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] uppercase tracking-[0.1em] text-muted">Target</span>
                    <select
                      value={area.targetLevel}
                      onChange={(event) =>
                        patchArea(index, { targetLevel: event.target.value as GoalTargetLevel })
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
                      value={area.priority}
                      onChange={(event) =>
                        patchArea(index, { priority: event.target.value as GoalPriority })
                      }
                      className={`${inputClass} mt-1`}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                </div>
              </div>
            ))}
          </section>

          {saveError ? <p className="text-sm text-red-700">{saveError}</p> : null}

          <div className="h-20" />

          <div className="sticky bottom-0 -mx-8 border-t border-line bg-paper/95 px-8 py-4 backdrop-blur lg:-mx-12 lg:px-12">
            <Button
              type="button"
              variant="primary"
              data-testid="goal-save"
              disabled={saving || !goalTitle.trim() || areas.length === 0}
              onClick={() => void saveMap()}
            >
              {saving ? 'Saving…' : 'Save map'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (stage === 'questions' && intake) {
    return (
      <div>
        <PageHeader
          eyebrow="Your goal"
          title="A few questions about your goal"
          description={`About “${intake.goalTitle}”. Tap the answers that fit, or add your own. The AI will use them to build the map.`}
        />

        <div className="space-y-5">
          <div className="rounded-2xl border border-line bg-sand/40 p-4 text-sm leading-relaxed text-stone-700">
            {intake.assumptions}
          </div>

          <SourcesList sources={intakeSources} showEmpty />

          {intake.questions.map((question) => {
            const selected = answers[question.id] ?? []
            const customAnswers = selected.filter(
              (answer) => answer !== 'Not sure' && !question.options.includes(answer)
            )
            return (
              <section
                key={question.id}
                data-testid="goal-question"
                className="rounded-2xl border border-line bg-white/60 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-medium text-ink">{question.text}</p>
                  <span className="text-[10px] uppercase tracking-[0.1em] text-muted">
                    {question.kind === 'single' ? 'Choose one' : 'Choose all that apply'}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {question.options.map((option) => (
                    <OptionChip
                      key={option}
                      active={selected.includes(option)}
                      onClick={() => selectAnswer(question, option)}
                    >
                      {option}
                    </OptionChip>
                  ))}
                  {!question.options.some((option) => /not sure/i.test(option)) ? (
                    <OptionChip
                      active={selected.includes('Not sure')}
                      onClick={() => selectAnswer(question, 'Not sure')}
                    >
                      Not sure
                    </OptionChip>
                  ) : null}
                </div>

                {customAnswers.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-[10px] uppercase tracking-[0.1em] text-muted">
                      Your answer
                    </p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {customAnswers.map((answer) => (
                        <OptionChip
                          key={answer}
                          testId="goal-custom-answer"
                          active
                          onClick={() => selectAnswer(question, answer)}
                        >
                          {answer}
                          <span className="ml-1 text-[9px] uppercase tracking-[0.08em] opacity-70">
                            yours
                          </span>
                        </OptionChip>
                      ))}
                    </div>
                  </div>
                ) : null}

                <CustomAnswerInput
                  question={question}
                  selected={selected}
                  onAdd={(answer) => addCustomAnswer(question, answer)}
                />
              </section>
            )
          })}

          {error ? <ErrorPanel error={error} onSettings={() => setRoute('settings')} /> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="primary"
              data-testid="goal-build"
              disabled={!allAnswered || building}
              onClick={() => void buildMap()}
            >
              {building ? 'Building your map…' : 'Build my map'}
            </Button>
            <Button
              type="button"
              disabled={asking || building}
              onClick={() => void askQuestions()}
            >
              {asking ? 'Asking…' : 'Ask different questions'}
            </Button>
            <Button type="button" disabled={asking || building} onClick={() => setStage('goal')}>
              Back
            </Button>
            {!allAnswered ? (
              <span className="text-sm text-muted">Answer every question to continue.</span>
            ) : null}
          </div>

          <p className="text-xs leading-relaxed text-muted">
            You can keep more than one goal. Use the switcher on Home to move between them.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="Your goal"
        title="What are you trying to become?"
        description="One sentence. The AI will ask a few short questions with options, then propose a map you can correct. No long form."
      />

      <div className="space-y-6">
        <label className="block rounded-2xl border border-line bg-white/60 p-5">
          <span className="text-[13px] font-medium text-ink">The goal</span>
          <p className="mt-1 text-xs text-muted">
            For example: move into a senior web developer role, learn cryptography for web apps,
            or get better at architecture decisions.
          </p>
          <textarea
            rows={2}
            data-testid="goal-input"
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            placeholder="I want to…"
            className={`${inputClass} mt-3 resize-y`}
          />
        </label>

        {error ? <ErrorPanel error={error} onSettings={() => setRoute('settings')} /> : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="primary"
            data-testid="goal-questions"
            disabled={goal.trim().length < 8 || asking}
            onClick={() => void askQuestions()}
          >
            {asking ? 'Choosing the questions…' : 'Generate questions'}
          </Button>
          <Button type="button" disabled={asking} onClick={cancel}>
            Cancel
          </Button>
          {goal.trim().length < 8 ? (
            <span className="text-sm text-muted">Write the goal in one clear sentence.</span>
          ) : null}
        </div>

        <p className="text-xs leading-relaxed text-muted">
          You can keep more than one goal. Saving this map adds another goal; the Home screen has a
          switcher.
        </p>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { PlacementGrade, PlacementView } from '../../shared/learning'
import { Portal } from './Portal'
import { SourcesList } from './SourcesList'
import { Button, inputClass } from './ui'

function resultTone(result: PlacementGrade['result']): string {
  if (result === 'pass') return 'border-emerald-200 bg-emerald-50/70'
  if (result === 'partial') return 'border-amber-200 bg-amber-50/70'
  return 'border-red-200 bg-red-50/70'
}

export function PlacementDialog({
  topicSlug,
  topicTitle,
  onClose,
  onFinished
}: {
  topicSlug: string
  topicTitle: string
  onClose: () => void
  onFinished: () => void
}): React.JSX.Element {
  const [view, setView] = useState<PlacementView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [grading, setGrading] = useState(false)
  const [feedback, setFeedback] = useState<PlacementGrade | null>(null)
  const [stopping, setStopping] = useState(false)
  const startedRef = useRef(false)

  async function start(): Promise<void> {
    if (!window.api) {
      setError('The application bridge is unavailable.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    setView(null)
    setFeedback(null)
    setAnswer('')

    try {
      const result = await window.api.placement.start(topicSlug)
      if (result.ok) {
        setView(result.view)
      } else {
        setError(result.error)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void start()
    // Start once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit(): Promise<void> {
    if (!view || !answer.trim() || grading) return

    setGrading(true)
    setError(null)

    try {
      const result = await window.api.placement.answer(view.sessionId, answer)
      if (result.ok) {
        setFeedback(result.grade)
        setView(result.view)
        setAnswer('')
      } else {
        setError(result.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setGrading(false)
    }
  }

  async function stop(): Promise<void> {
    if (!view) return
    setStopping(true)
    setError(null)
    try {
      const result = await window.api.placement.stop(view.sessionId)
      if (result.ok) {
        setView(result.view)
        setFeedback(null)
      } else {
        setError(result.error)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setStopping(false)
    }
  }

  const summary = view?.summary ?? null

  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
        <div className="absolute inset-0 bg-ink/35" />

      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl border border-line bg-paper p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Placement test
            </p>
            <h2 className="mt-1 font-serif text-2xl leading-tight text-ink">
              {view?.topicTitle ?? topicTitle}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Adaptive questions. Pass moves up, fail moves down. At most eight questions; each
              answer is recorded as placement evidence.
            </p>
          </div>
          <button
            type="button"
            data-testid="placement-close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-stone-500 transition hover:bg-sand hover:text-ink"
            aria-label="Close placement"
          >
            ×
          </button>
        </div>

        {loading ? (
          <div className="mt-8 flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Choosing the first question…</p>
          </div>
        ) : null}

        {!loading && error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50/70 p-4">
            <p className="text-sm text-red-800">{error}</p>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="primary" onClick={() => void start()}>
                Try again
              </Button>
              <Button type="button" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : null}

        {!loading && !error && summary ? (
          <div data-testid="placement-summary" className="mt-6">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-800">
                Placement complete
              </p>
              <p className="mt-2 text-sm leading-relaxed text-stone-700">
                {summary.assessed} question{summary.assessed === 1 ? '' : 's'} answered.
                Passing marks the matching step as covered and records placement evidence.
                Partial answers become practiced; failed answers stay seen.
              </p>

              {summary.known.length > 0 ? (
                <div className="mt-4">
                  <p className="text-xs font-medium text-emerald-900">Already solid</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-stone-700">
                    {summary.known.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {summary.unknown.length > 0 ? (
                <div className="mt-4">
                  <p className="text-xs font-medium text-stone-700">Still to learn</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-stone-700">
                    {summary.unknown.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant="primary" data-testid="placement-done" onClick={onFinished}>
                Back to the lesson
              </Button>
            </div>
          </div>
        ) : null}

        {!loading && !error && view && !summary && view.question ? (
          <div className="mt-6">
            <div className="flex items-center justify-between gap-3 text-xs text-muted">
              <span>
                Question {view.asked + 1} of up to {view.maxQuestions}
              </span>
              <button
                type="button"
                onClick={() => void stop()}
                disabled={stopping}
                className="text-stone-500 underline hover:text-ink disabled:opacity-50"
              >
                Stop here
              </button>
            </div>

            <div
              data-testid="placement-question"
              className="mt-3 rounded-2xl border border-line bg-white/60 p-5"
            >
              <p className="font-mono text-[10px] text-muted">{view.question.nodeId}</p>
              <p className="mt-1 font-serif text-xl leading-snug text-ink">
                {view.question.label}
              </p>
              <p className="mt-4 text-sm font-medium leading-relaxed text-ink">
                {view.question.prompt}
              </p>
              <p className="mt-1 text-xs text-muted">Answer from memory. No notes, no hints.</p>

              {view.sources.length > 0 ? (
                <div className="mt-2">
                  <SourcesList sources={view.sources} />
                </div>
              ) : null}

              <textarea
                data-testid="placement-answer"
                rows={6}
                value={answer}
                disabled={grading}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="What do you remember?"
                className={`${inputClass} mt-3 resize-y`}
              />

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="primary"
                  data-testid="placement-submit"
                  disabled={!answer.trim() || grading}
                  onClick={() => void submit()}
                >
                  {grading ? 'Checking…' : 'Submit answer'}
                </Button>
              </div>
            </div>

            {feedback ? (
              <div
                data-testid="placement-result"
                className={`mt-3 rounded-2xl border p-4 ${resultTone(feedback.result)}`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                  {feedback.result === 'pass'
                    ? 'Placed above'
                    : feedback.result === 'partial'
                      ? 'Partly placed'
                      : 'Placed below'}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-stone-800">{feedback.feedback}</p>
                {feedback.missedPoints.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-stone-700">
                    {feedback.missedPoints.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      </div>
    </Portal>
  )
}

import { useEffect, useState } from 'react'
import type { ReviewGradePayload, ReviewItem, ReviewQueue } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function dueLabel(item: ReviewItem): string {
  if (item.overdueDays <= 0) return 'Due today'
  return `Overdue by ${item.overdueDays} day${item.overdueDays === 1 ? '' : 's'}`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

function resultTone(result: ReviewGradePayload['result']): string {
  if (result === 'pass') return 'border-emerald-200 bg-emerald-50/70'
  if (result === 'partial') return 'border-amber-200 bg-amber-50/70'
  return 'border-red-200 bg-red-50/70'
}

export default function Review(): React.JSX.Element {
  const setDueCount = useUi((state) => state.setDueCount)
  const [queue, setQueue] = useState<ReviewQueue | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<ReviewItem | null>(null)
  const [answer, setAnswer] = useState('')
  const [grading, setGrading] = useState(false)
  const [result, setResult] = useState<ReviewGradePayload | null>(null)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      if (!window.api) {
        setError('The application bridge is unavailable.')
        setLoading(false)
        return
      }

      try {
        const due = await window.api.reviews.due()
        if (cancelled) return
        setQueue(due)
        setDueCount(due.count)
        setLoading(false)
      } catch (caught) {
        if (cancelled) return
        setError(caught instanceof Error ? caught.message : String(caught))
        setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [setDueCount])

  async function refreshQueue(): Promise<void> {
    if (!window.api) return
    const due = await window.api.reviews.due()
    setQueue(due)
    setDueCount(due.count)
  }

  function start(item: ReviewItem): void {
    setActive(item)
    setAnswer('')
    setResult(null)
    setError(null)
  }

  function back(): void {
    setActive(null)
    setAnswer('')
    setResult(null)
    setError(null)
  }

  async function submit(): Promise<void> {
    if (!active || !answer.trim() || grading) return

    setGrading(true)
    setError(null)

    try {
      const response = await window.api.reviews.grade(active.nodeId, answer)
      if (response.ok) {
        setResult(response.review)
        await refreshQueue()
      } else {
        setError(response.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setGrading(false)
    }
  }

  if (active) {
    return (
      <div className="mx-auto max-w-2xl">
        <button
          type="button"
          onClick={back}
          className="text-sm text-muted transition hover:text-ink"
        >
          ← Back to queue
        </button>

        <div className="mt-4 rounded-2xl border border-line bg-white/60 p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            {active.topicTitle} · review
          </p>
          <h1 className="mt-2 font-serif text-3xl leading-tight text-ink">{active.label}</h1>
          <p className="mt-1 text-xs text-muted">
            {result
              ? `Reviewed just now · next in ${result.intervalDays} day${
                  result.intervalDays === 1 ? '' : 's'
                }`
              : `${dueLabel(active)} · last tested ${
                  active.lastTestedAt ? formatDate(active.lastTestedAt) : 'never'
                }`}
          </p>

          <p className="mt-6 text-sm font-medium leading-relaxed text-ink">{active.question}</p>
          <p className="mt-1 text-xs text-muted">Answer from memory. No notes, no hints.</p>

          {!result ? (
            <>
              <textarea
                data-testid="review-answer"
                rows={7}
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="What do you remember?"
                className={`${inputClass} mt-3 resize-y`}
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="primary"
                  data-testid="review-submit"
                  disabled={!answer.trim() || grading}
                  onClick={() => void submit()}
                >
                  {grading ? 'Checking…' : 'Submit answer'}
                </Button>
                <Button type="button" onClick={back}>
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <div
              data-testid="review-result"
              className={`mt-5 rounded-2xl border p-5 ${resultTone(result.result)}`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                {result.result === 'pass'
                  ? 'Recalled'
                  : result.result === 'partial'
                    ? 'Partly recalled'
                    : 'Not recalled'}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-stone-800">{result.feedback}</p>

              {result.missedPoints.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-stone-700">
                  {result.missedPoints.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              ) : null}

              <p className="mt-4 text-sm font-medium text-stone-800">
                Next review: {formatDate(result.nextReviewAt)} · in {result.intervalDays} day
                {result.intervalDays === 1 ? '' : 's'}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" variant="primary" onClick={back}>
                  Back to queue
                </Button>
              </div>
            </div>
          )}

          {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        </div>
      </div>
    )
  }

  const groups = new Map<string, ReviewItem[]>()
  for (const item of queue?.items ?? []) {
    const bucket = groups.get(item.topicTitle) ?? []
    bucket.push(item)
    groups.set(item.topicTitle, bucket)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Review"
        title="Review what is due"
        description="Old tests come back on a schedule. Answer first; the tutor grades against the same rubric."
      />

      {loading ? (
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Checking what is due…</p>
          </div>
        </div>
      ) : null}

      {!loading && error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
          <p className="font-medium text-red-800">Could not load the review queue.</p>
          <p className="mt-2 text-sm text-stone-700">{error}</p>
        </div>
      ) : null}

      {!loading && !error && queue && queue.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white/40 p-10 text-center">
          <p className="font-serif text-xl text-ink">All caught up</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Nothing is due. Finish a lesson and the first review will be scheduled automatically.
          </p>
        </div>
      ) : null}

      {!loading && !error && queue && queue.items.length > 0 ? (
        <div className="space-y-8">
          <p className="text-sm text-muted">
            {queue.count} review{queue.count === 1 ? '' : 's'} due
          </p>

          {[...groups.entries()].map(([topicTitle, items]) => (
            <section key={topicTitle}>
              <h2 className="font-serif text-xl text-ink">{topicTitle}</h2>
              <div className="mt-3 space-y-2">
                {items.map((item) => (
                  <div
                    key={item.nodeId}
                    data-testid="review-item"
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white/60 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{item.label}</p>
                      <p
                        className={`mt-1 text-xs ${
                          item.overdueDays > 0 ? 'text-red-700' : 'text-muted'
                        }`}
                      >
                        {dueLabel(item)} · every {item.intervalDays} day
                        {item.intervalDays === 1 ? '' : 's'} · confidence{' '}
                        {item.confidence.toFixed(2)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      data-testid="review-start"
                      onClick={() => start(item)}
                    >
                      Review
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  )
}

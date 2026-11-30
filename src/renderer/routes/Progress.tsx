import { useEffect, useState } from 'react'
import type { ProgressOverview } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui'

function formatPercent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`
}

function formatRating(value: number | null): string {
  return value === null ? '—' : value.toFixed(1)
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : value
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
    <div className="rounded-2xl border border-line bg-white/60 p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 font-serif text-3xl text-ink">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  )
}

function Stars({ rating }: { rating: number }): React.JSX.Element {
  return (
    <span aria-label={`${rating} out of 5`} className="text-sm tracking-[0.12em] text-amber-600">
      {'★'.repeat(rating)}
      <span className="text-stone-300">{'★'.repeat(Math.max(0, 5 - rating))}</span>
    </span>
  )
}

export default function Progress(): React.JSX.Element {
  const [overview, setOverview] = useState<ProgressOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportPath, setExportPath] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      if (!window.api) {
        setError('The application bridge is unavailable.')
        setLoading(false)
        return
      }

      try {
        const data = await window.api.metrics.overview()
        if (cancelled) return
        setOverview(data)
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
  }, [])

  async function exportCsv(): Promise<void> {
    if (!window.api || exporting) return
    setExporting(true)
    setExportPath(null)
    setExportError(null)

    try {
      const result = await window.api.metrics.export()
      if (result.ok) {
        setExportPath(result.path ?? null)
      } else {
        setExportError(result.error)
      }
    } catch (caught) {
      setExportError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Progress"
        title="How it is going"
        description="First-try pass rates, sessions, and your own ratings compared with a plain chat."
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="primary"
          data-testid="progress-export"
          disabled={exporting}
          onClick={() => void exportCsv()}
        >
          {exporting ? 'Exporting…' : 'Export CSV'}
        </Button>
        {exportPath ? (
          <span className="max-w-full break-all font-mono text-[11px] text-muted">{exportPath}</span>
        ) : null}
        {exportError ? <span className="text-sm text-red-700">{exportError}</span> : null}
      </div>

      {loading ? (
        <div className="mt-6 rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Reading the record…</p>
          </div>
        </div>
      ) : null}

      {!loading && error ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/70 p-6">
          <p className="font-medium text-red-800">Could not load progress.</p>
          <p className="mt-2 text-sm text-stone-700">{error}</p>
        </div>
      ) : null}

      {!loading && !error && overview ? (
        <div data-testid="progress-summary">
          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <Stat
              label="First-try pass rate"
              value={formatPercent(overview.overallPassRate)}
              note="Across all first attempts"
            />
            <Stat
              label="Sessions"
              value={String(overview.totalSessions)}
              note="Lesson sessions started"
            />
            <Stat
              label="Rated steps"
              value={String(overview.ratingCount)}
              note="Completed steps you rated"
            />
            <Stat
              label="Average rating"
              value={formatRating(overview.averageRating)}
              note="1–5, compared with plain chat"
            />
          </div>

          <p className="mt-2 text-xs leading-relaxed text-muted">
            First-try rate counts only the first attempt at each step. Retries are recorded but do
            not lower it.
          </p>

          <section className="mt-8">
            <h2 className="font-serif text-xl text-ink">By topic</h2>
            {overview.topics.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No topics yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white/60">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sand/50 text-[10px] uppercase tracking-[0.12em] text-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Topic</th>
                      <th className="px-3 py-3 font-semibold">Sessions</th>
                      <th className="px-3 py-3 font-semibold">First attempts</th>
                      <th className="px-3 py-3 font-semibold">First-try rate</th>
                      <th className="px-3 py-3 font-semibold">Ratings</th>
                      <th className="px-3 py-3 font-semibold">Avg rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.topics.map((topic) => (
                      <tr
                        key={topic.slug}
                        data-testid="progress-topic"
                        className="border-t border-line/70"
                      >
                        <td className="max-w-[420px] truncate px-4 py-3 font-medium text-ink">
                          {topic.title}
                        </td>
                        <td className="px-3 py-3 text-stone-600">{topic.sessions}</td>
                        <td className="px-3 py-3 text-stone-600">{topic.attempts}</td>
                        <td className="px-3 py-3 text-stone-600">
                          {formatPercent(topic.passRate)}
                        </td>
                        <td className="px-3 py-3 text-stone-600">{topic.ratingCount}</td>
                        <td className="px-3 py-3 text-stone-600">
                          {formatRating(topic.averageRating)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-8">
            <h2 className="font-serif text-xl text-ink">Recent ratings</h2>
            <p className="mt-1 text-xs text-muted">
              The note is your comparison with just asking a chatbot.
            </p>

            {overview.recentRatings.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-line bg-white/40 p-8 text-center">
                <p className="font-serif text-lg text-ink">No ratings yet</p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
                  Finish a step and rate the session. The rating is what makes this page an
                  evaluation rather than a scoreboard.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {overview.recentRatings.map((entry) => (
                  <div
                    key={entry.metricId}
                    data-testid="progress-rating"
                    className="rounded-2xl border border-line bg-white/60 px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-ink">{entry.topicTitle}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {formatDate(entry.createdAt)}
                        </p>
                      </div>
                      <Stars rating={entry.rating} />
                    </div>
                    {entry.note ? (
                      <p className="mt-2 text-sm leading-relaxed text-stone-600">
                        <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                          vs. plain chat
                        </span>
                        {entry.note}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  )
}

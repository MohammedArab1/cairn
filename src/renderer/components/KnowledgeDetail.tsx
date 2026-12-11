import { useEffect, useState } from 'react'
import type {
  KnowledgeDetail as KnowledgeDetailData,
  KnowledgeEdgeView,
  KnowledgeNodeView,
  MasteryState,
  ReviewGradePayload
} from '../../shared/learning'
import { MasteryBadge } from './MasteryBadge'
import { Portal } from './Portal'
import { Button, inputClass } from './ui'

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : '—'
}

function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : value
}

function resultTone(result: string): string {
  if (result === 'pass') return 'text-emerald-700'
  if (result === 'partial') return 'text-amber-700'
  return 'text-red-700'
}

export function KnowledgeDetail({
  detail,
  loading,
  nodes,
  onClose,
  onChanged
}: {
  detail: KnowledgeDetailData | null
  loading: boolean
  nodes: KnowledgeNodeView[]
  onClose: () => void
  onChanged: () => Promise<void> | void
}): React.JSX.Element {
  const [label, setLabel] = useState('')
  const [savingLabel, setSavingLabel] = useState(false)
  const [marking, setMarking] = useState(false)
  const [testAnswer, setTestAnswer] = useState('')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<ReviewGradePayload | null>(null)
  const [edgeTarget, setEdgeTarget] = useState('')
  const [edgeKind, setEdgeKind] = useState<'prereq' | 'related'>('prereq')
  const [edgeBusy, setEdgeBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLabel(detail?.node.label ?? '')
    setTestAnswer('')
    setTestResult(null)
    setEdgeTarget('')
    setError(null)
  }, [detail?.node.id])

  useEffect(() => {
    if (detail) setLabel(detail.node.label)
  }, [detail?.node.label])

  if (!detail) {
    return (
      <Portal>
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            aria-label="Close capability details"
            className="absolute inset-0 bg-ink/25"
            onClick={onClose}
          />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-[480px] items-center justify-center border-l border-line bg-paper p-8 shadow-2xl">
            <p className="text-sm text-muted">{loading ? 'Loading capability…' : 'Capability not found.'}</p>
          </aside>
        </div>
      </Portal>
    )
  }

  async function saveLabel(): Promise<void> {
    if (!detail) return
    setSavingLabel(true)
    setError(null)
    try {
      await window.api.knowledge.updateLabel(detail.node.id, label)
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSavingLabel(false)
    }
  }

  async function mark(state: MasteryState): Promise<void> {
    if (!detail) return
    setMarking(true)
    setError(null)
    try {
      await window.api.knowledge.setMastery(detail.node.id, state)
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setMarking(false)
    }
  }

  async function submitTest(): Promise<void> {
    if (!detail || !testAnswer.trim() || testing) return
    setTesting(true)
    setError(null)
    try {
      const response = await window.api.reviews.grade(detail.node.id, testAnswer)
      if (response.ok) {
        setTestResult(response.review)
        await onChanged()
      } else {
        setError(response.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setTesting(false)
    }
  }

  async function addEdge(): Promise<void> {
    if (!detail || !edgeTarget) return
    setEdgeBusy(true)
    setError(null)
    try {
      await window.api.knowledge.addEdge(detail.node.id, edgeTarget, edgeKind)
      setEdgeTarget('')
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setEdgeBusy(false)
    }
  }

  async function removeEdge(edge: KnowledgeEdgeView): Promise<void> {
    if (!detail) return
    setEdgeBusy(true)
    setError(null)
    try {
      await window.api.knowledge.removeEdge(detail.node.id, edge.id, edge.kind)
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setEdgeBusy(false)
    }
  }

  async function archive(): Promise<void> {
    if (!detail) return
    if (!window.confirm('Archive this capability? Its evidence stays in the database, but it disappears from the graph and the review queue.')) return
    setError(null)
    try {
      await window.api.knowledge.archive(detail.node.id)
      onClose()
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function deleteNode(): Promise<void> {
    if (!detail) return
    if (
      !window.confirm(
        'Delete this capability permanently? Its evidence and links are removed too. This cannot be undone. If it belongs to a plan, use Archive instead.'
      )
    ) {
      return
    }

    setError(null)
    try {
      await window.api.knowledge.delete(detail.node.id)
      onClose()
      await onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const targets = nodes.filter((node) => node.id !== detail.node.id)

  return (
    <Portal>
      <div className="fixed inset-0 z-40">
        <button
          type="button"
          aria-label="Close capability details"
          className="absolute inset-0 bg-ink/25"
          onClick={onClose}
        />

        <aside
          data-testid="knowledge-detail"
          className="absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col border-l border-line bg-paper shadow-2xl"
        >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Capability
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-stone-500 transition hover:bg-sand hover:text-ink"
            aria-label="Close"
          >
            ×
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <div>
            <p className="break-all font-mono text-[10px] text-muted">{detail.node.id}</p>
            <h2 className="mt-1 font-serif text-2xl leading-snug text-ink">{detail.node.label}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <MasteryBadge state={detail.node.masteryState} />
              {detail.node.due ? (
                <span className="text-xs font-medium text-blue-700">Ready for review</span>
              ) : null}
              <span className="text-xs text-muted">· {detail.node.topicTitle}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Scheduling
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-muted">Last tested</dt>
                <dd className="mt-0.5 text-ink">{formatDate(detail.node.lastTestedAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Next review</dt>
                <dd className="mt-0.5 text-ink">{formatDate(detail.node.nextReviewAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Interval</dt>
                <dd className="mt-0.5 text-ink">
                  {detail.node.intervalDays} day{detail.node.intervalDays === 1 ? '' : 's'}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <p className="text-[13px] font-medium text-ink">Label</p>
            <p className="mt-0.5 text-xs text-muted">
              A capability should be a “can do” statement, not a topic name.
            </p>
            <div className="mt-2 flex gap-2">
              <input
                data-testid="knowledge-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                className={inputClass}
              />
              <Button
                type="button"
                data-testid="knowledge-save-label"
                disabled={savingLabel || label.trim().length < 3 || label.trim() === detail.node.label}
                onClick={() => void saveLabel()}
              >
                {savingLabel ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>

          <div>
            <p className="text-[13px] font-medium text-ink">Mastery</p>
            <p className="mt-0.5 text-xs text-muted">
              Your own assessment. The tutor trusts it. Proven means it will be skipped in future
              lessons.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                data-testid="mark-seen"
                variant={detail.node.masteryState === 'seen' ? 'primary' : 'secondary'}
                disabled={marking}
                onClick={() => void mark('seen')}
              >
                Seen
              </Button>
              <Button
                type="button"
                data-testid="mark-practiced"
                variant={detail.node.masteryState === 'practiced' ? 'primary' : 'secondary'}
                disabled={marking}
                onClick={() => void mark('practiced')}
              >
                Practiced
              </Button>
              <Button
                type="button"
                data-testid="mark-proven"
                variant={detail.node.masteryState === 'proven' ? 'primary' : 'secondary'}
                disabled={marking}
                onClick={() => void mark('proven')}
              >
                Proven
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white/60 p-4">
            <p className="text-[13px] font-medium text-ink">Test now</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{detail.question}</p>

            {!testResult ? (
              <>
                <textarea
                  data-testid="knowledge-test-answer"
                  rows={4}
                  value={testAnswer}
                  onChange={(event) => setTestAnswer(event.target.value)}
                  placeholder="Answer from memory"
                  className={`${inputClass} mt-3 resize-y`}
                />
                <Button
                  type="button"
                  variant="primary"
                  data-testid="knowledge-test-submit"
                  className="mt-2"
                  disabled={!testAnswer.trim() || testing}
                  onClick={() => void submitTest()}
                >
                  {testing ? 'Checking…' : 'Submit'}
                </Button>
              </>
            ) : (
              <div
                data-testid="knowledge-test-result"
                className="mt-3 rounded-xl border border-line bg-paper/60 p-3"
              >
                <p className={`text-[11px] font-semibold uppercase tracking-[0.1em] ${resultTone(testResult.result)}`}>
                  {testResult.result}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-stone-800">{testResult.feedback}</p>
                <p className="mt-2 text-xs text-muted">
                  Next review in {testResult.intervalDays} day
                  {testResult.intervalDays === 1 ? '' : 's'}.
                </p>
                <Button
                  type="button"
                  className="mt-2"
                  onClick={() => {
                    setTestResult(null)
                    setTestAnswer('')
                  }}
                >
                  Test again
                </Button>
              </div>
            )}
          </div>

          <div>
            <p className="text-[13px] font-medium text-ink">Evidence</p>
            <div className="mt-2 space-y-2">
              {detail.evidence.length === 0 ? (
                <p className="text-xs text-muted">No evidence yet.</p>
              ) : (
                detail.evidence.map((item) => (
                  <div
                    key={item.id}
                    data-testid="evidence-item"
                    className="rounded-xl border border-line bg-white/60 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${resultTone(item.result)}`}>
                        {item.result}
                      </span>
                      <span className="text-[10px] text-muted">{formatDateTime(item.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600">
                      {item.kind}
                      {item.note ? ` · ${item.note}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <p className="text-[13px] font-medium text-ink">Mastery history</p>
            <div className="mt-2 space-y-2">
              {detail.masteryEvents.length === 0 ? (
                <p className="text-xs text-muted">No mastery changes yet.</p>
              ) : (
                detail.masteryEvents.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-line bg-white/60 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <MasteryBadge state={item.state} />
                      <span className="text-[10px] text-muted">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600">
                      {item.source}
                      {item.note ? ` · ${item.note}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <p className="text-[13px] font-medium text-ink">Prerequisites</p>
            <div className="mt-2 space-y-2">
              {detail.prereqs.length === 0 ? (
                <p className="text-xs text-muted">None.</p>
              ) : (
                detail.prereqs.map((edge) => (
                  <div
                    key={edge.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-white/60 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate text-stone-700">{edge.label}</span>
                    <button
                      type="button"
                      disabled={edgeBusy}
                      onClick={() => void removeEdge(edge)}
                      className="shrink-0 text-red-600 hover:underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>

            <p className="mt-4 text-[13px] font-medium text-ink">Related</p>
            <div className="mt-2 space-y-2">
              {detail.related.length === 0 ? (
                <p className="text-xs text-muted">None.</p>
              ) : (
                detail.related.map((edge) => (
                  <div
                    key={edge.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-white/60 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate text-stone-700">{edge.label}</span>
                    <button
                      type="button"
                      disabled={edgeBusy}
                      onClick={() => void removeEdge(edge)}
                      className="shrink-0 text-red-600 hover:underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>

            {targets.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <select
                  data-testid="knowledge-edge-target"
                  value={edgeTarget}
                  onChange={(event) => setEdgeTarget(event.target.value)}
                  className={`${inputClass} min-w-0 flex-1`}
                >
                  <option value="">Add a link to…</option>
                  {targets.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.label}
                    </option>
                  ))}
                </select>
                <select
                  data-testid="knowledge-edge-kind"
                  value={edgeKind}
                  onChange={(event) => setEdgeKind(event.target.value as 'prereq' | 'related')}
                  className={`${inputClass} w-32`}
                >
                  <option value="prereq">Prerequisite</option>
                  <option value="related">Related</option>
                </select>
                <Button
                  type="button"
                  data-testid="knowledge-add-edge"
                  disabled={!edgeTarget || edgeBusy}
                  onClick={() => void addEdge()}
                >
                  Add
                </Button>
              </div>
            ) : null}
          </div>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-sm text-red-800">
              {error}
            </div>
          ) : null}

          <div className="border-t border-line pt-4">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="danger" onClick={() => void archive()}>
                Archive capability
              </Button>
              <Button type="button" variant="danger" onClick={() => void deleteNode()}>
                Delete permanently
              </Button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Archiving hides it from the graph, the list, and reviews while keeping its evidence.
              Deleting removes the capability and its evidence; it is refused if a plan step still
              uses it.
            </p>
          </div>
        </div>
      </aside>
      </div>
    </Portal>
  )
}

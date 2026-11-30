import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  KnowledgeDetail as KnowledgeDetailData,
  KnowledgeNodeView,
  KnowledgeSnapshot
} from '../../shared/learning'
import { GraphCanvas } from '../components/GraphCanvas'
import { KnowledgeDetail } from '../components/KnowledgeDetail'
import { PageHeader } from '../components/PageHeader'
import { Portal } from '../components/Portal'
import { StatusBadge } from '../components/StatusBadge'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function dueText(node: KnowledgeNodeView): string {
  if (node.due) return 'Due now'
  if (!node.nextReviewAt) return '—'
  const date = new Date(node.nextReviewAt)
  if (!Number.isFinite(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function confidenceTone(value: number): string {
  if (value >= 0.7) return 'bg-emerald-500'
  if (value >= 0.25) return 'bg-amber-500'
  return 'bg-stone-400'
}

export default function Knowledge(): React.JSX.Element {
  const setDueCount = useUi((state) => state.setDueCount)
  const [snapshot, setSnapshot] = useState<KnowledgeSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [topic, setTopic] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState<'label' | 'confidence' | 'due'>('label')
  const [view, setView] = useState<'list' | 'graph'>('list')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<KnowledgeDetailData | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [addLabel, setAddLabel] = useState('')
  const [addTopic, setAddTopic] = useState('general')
  const [addPrereq, setAddPrereq] = useState('')
  const [addBusy, setAddBusy] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (addOpen) return
        event.preventDefault()
        searchRef.current?.focus()
      }

      if (event.key === 'Escape') {
        setAddOpen(false)
        setSelectedId(null)
        setDetail(null)
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [addOpen])

  useEffect(() => {
    let cancelled = false

    const timer = setTimeout(() => {
      void (async () => {
        if (!window.api) {
          if (!cancelled) {
            setError('The application bridge is unavailable.')
            setLoading(false)
          }
          return
        }

        try {
          const result = await window.api.knowledge.list({
            search: search.trim() || undefined,
            topicSlug: topic === 'all' ? undefined : topic,
            status: status === 'all' ? undefined : status
          })
          if (cancelled) return
          setSnapshot(result)
          setError(null)
          try {
            setDueCount(await window.api.reviews.count())
          } catch {
            // The badge is not critical to rendering the page.
          }
        } catch (caught) {
          if (!cancelled) {
            setError(caught instanceof Error ? caught.message : String(caught))
          }
        } finally {
          if (!cancelled) setLoading(false)
        }
      })()
    }, 200)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [search, topic, status, setDueCount])

  const nodes = useMemo(() => {
    const list = [...(snapshot?.nodes ?? [])]
    if (sort === 'label') list.sort((a, b) => a.label.localeCompare(b.label))
    else if (sort === 'confidence') list.sort((a, b) => b.confidence - a.confidence)
    else {
      list.sort((a, b) =>
        (a.nextReviewAt ?? '9999-12-31').localeCompare(b.nextReviewAt ?? '9999-12-31')
      )
    }
    return list
  }, [snapshot, sort])

  const edges = snapshot?.edges ?? []

  async function refresh(): Promise<void> {
    if (!window.api) return
    const result = await window.api.knowledge.list({
      search: search.trim() || undefined,
      topicSlug: topic === 'all' ? undefined : topic,
      status: status === 'all' ? undefined : status
    })
    setSnapshot(result)
    try {
      setDueCount(await window.api.reviews.count())
    } catch {
      // The badge is not critical to rendering the page.
    }
  }

  async function openDetail(nodeId: string): Promise<void> {
    if (!window.api) return
    setSelectedId(nodeId)
    setDetail(null)
    setDetailLoading(true)
    try {
      setDetail(await window.api.knowledge.detail(nodeId))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleChanged(): Promise<void> {
    await refresh()
    if (!selectedId) return
    const next = await window.api.knowledge.detail(selectedId)
    if (next) {
      setDetail(next)
    } else {
      setSelectedId(null)
      setDetail(null)
    }
  }

  function closeDetail(): void {
    setSelectedId(null)
    setDetail(null)
  }

  function openAdd(): void {
    setAddTopic(topic !== 'all' ? topic : (snapshot?.topics[0]?.slug ?? 'general'))
    setAddLabel('')
    setAddPrereq('')
    setAddError(null)
    setAddOpen(true)
  }

  async function addNode(): Promise<void> {
    if (!window.api || addLabel.trim().length < 3) return
    setAddBusy(true)
    setAddError(null)
    try {
      const created = await window.api.knowledge.addNode({
        label: addLabel.trim(),
        topicSlug: addTopic,
        prereqId: addPrereq || null
      })
      setAddOpen(false)
      await refresh()
      setSelectedId(created.node.id)
      setDetail(created)
    } catch (caught) {
      setAddError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setAddBusy(false)
    }
  }

  const topicOptions = snapshot?.topics ?? []
  const hasAddTopic = topicOptions.some((item) => item.slug === addTopic)

  return (
    <div>
      <PageHeader
        eyebrow="Knowledge"
        title="Your knowledge"
        description="Every capability with the evidence behind it. The list is the primary view; the graph is a second look."
      />

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[180px] flex-1">
          <span className="text-[11px] uppercase tracking-[0.12em] text-muted">Search</span>
          <input
            ref={searchRef}
            data-testid="knowledge-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Label or id"
            className={`${inputClass} mt-1`}
          />
        </label>

        <label>
          <span className="text-[11px] uppercase tracking-[0.12em] text-muted">Topic</span>
          <select
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            className={`${inputClass} mt-1`}
          >
            <option value="all">All topics</option>
            {topicOptions.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.title}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="text-[11px] uppercase tracking-[0.12em] text-muted">Status</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={`${inputClass} mt-1`}
          >
            <option value="all">All</option>
            <option value="known">Known</option>
            <option value="learning">Learning</option>
            <option value="unknown">Unknown</option>
            <option value="decayed">Decayed</option>
            <option value="due">Due</option>
          </select>
        </label>

        <label>
          <span className="text-[11px] uppercase tracking-[0.12em] text-muted">Sort</span>
          <select
            value={sort}
            onChange={(event) =>
              setSort(event.target.value as 'label' | 'confidence' | 'due')
            }
            className={`${inputClass} mt-1`}
          >
            <option value="label">Label</option>
            <option value="confidence">Confidence</option>
            <option value="due">Next review</option>
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line bg-white p-0.5">
          <button
            type="button"
            data-testid="view-list"
            onClick={() => setView('list')}
            className={`rounded-lg px-3 py-1.5 text-xs transition ${
              view === 'list' ? 'bg-ink text-paper' : 'text-stone-600 hover:bg-sand'
            }`}
          >
            List
          </button>
          <button
            type="button"
            data-testid="view-graph"
            onClick={() => setView('graph')}
            className={`rounded-lg px-3 py-1.5 text-xs transition ${
              view === 'graph' ? 'bg-ink text-paper' : 'text-stone-600 hover:bg-sand'
            }`}
          >
            Graph
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted">
            {nodes.length} capabilit{nodes.length === 1 ? 'y' : 'ies'}
          </span>
          <Button type="button" variant="primary" data-testid="knowledge-add" onClick={openAdd}>
            Add capability
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="mt-6 rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Loading your knowledge…</p>
          </div>
        </div>
      ) : null}

      {!loading && error ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/70 p-6">
          <p className="font-medium text-red-800">Could not load the knowledge graph.</p>
          <p className="mt-2 text-sm text-stone-700">{error}</p>
        </div>
      ) : null}

      {!loading && !error && view === 'list' ? (
        nodes.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-line bg-white/40 p-10 text-center">
            <p className="font-serif text-xl text-ink">Nothing here yet</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              Finish a lesson, or add a capability by hand, and it will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-white/60">
            <table className="w-full text-left text-sm">
              <thead className="bg-sand/50 text-[10px] uppercase tracking-[0.12em] text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Capability</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Confidence</th>
                  <th className="px-3 py-3 font-semibold">Evidence</th>
                  <th className="px-3 py-3 font-semibold">Due</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map((node) => (
                  <tr
                    key={node.id}
                    data-testid="knowledge-row"
                    onClick={() => void openDetail(node.id)}
                    className="cursor-pointer border-t border-line/70 transition hover:bg-sand/40"
                  >
                    <td className="max-w-[560px] px-4 py-3">
                      <p className="truncate font-medium text-ink">{node.label}</p>
                      <p className="mt-0.5 truncate text-[10px] text-muted">
                        {node.topicTitle} · <span className="font-mono">{node.id}</span>
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={node.status} due={node.due} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-sand">
                          <div
                            className={`h-full rounded-full ${confidenceTone(node.confidence)}`}
                            style={{ width: `${Math.round(node.confidence * 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-muted">
                          {Math.round(node.confidence * 100)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-stone-600">{node.evidenceCount}</td>
                    <td
                      className={`whitespace-nowrap px-3 py-3 text-xs ${
                        node.due ? 'font-medium text-blue-700' : 'text-stone-600'
                      }`}
                    >
                      {dueText(node)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {!loading && !error && view === 'graph' ? (
        <div className="mt-6 rounded-2xl border border-line bg-white/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-[11px] text-muted">
            <div className="flex flex-wrap items-center gap-4">
              {[
                ['Known', 'bg-emerald-500'],
                ['Learning', 'bg-amber-500'],
                ['Due', 'bg-blue-500'],
                ['Decayed', 'bg-red-500'],
                ['Unknown', 'bg-stone-400']
              ].map(([label, color]) => (
                <span key={label} className="inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${color}`} />
                  {label}
                </span>
              ))}
            </div>
            <span>Drag to pan · scroll to zoom · click to open</span>
          </div>
          <div className="h-[560px] overflow-hidden rounded-xl bg-paper/50">
            <GraphCanvas
              nodes={nodes}
              edges={edges}
              selectedId={selectedId}
              onSelect={(id) => void openDetail(id)}
            />
          </div>
        </div>
      ) : null}

      {selectedId ? (
        <KnowledgeDetail
          detail={detail}
          loading={detailLoading}
          nodes={nodes}
          onClose={closeDetail}
          onChanged={handleChanged}
        />
      ) : null}

      {addOpen ? (
        <Portal>
          <div className="fixed inset-0 z-40 flex items-center justify-center p-6">
            <button
              type="button"
              aria-label="Close add capability"
              className="absolute inset-0 bg-ink/25"
              onClick={() => setAddOpen(false)}
            />
            <div
              data-testid="add-node-modal"
              className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-paper p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                    Knowledge
                  </p>
                  <h2 className="mt-1 font-serif text-2xl text-ink">Add a capability</h2>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
                    Use this for something you already know, or a gap you want to track. A good label
                    is a “can do” statement, not a topic name.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setAddOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg text-stone-500 transition hover:bg-sand hover:text-ink"
                >
                  ×
                </button>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-[13px] font-medium text-ink">Label</span>
                  <input
                    data-testid="add-node-label"
                    value={addLabel}
                    onChange={(event) => setAddLabel(event.target.value)}
                    placeholder="Can explain …"
                    className={`${inputClass} mt-2`}
                  />
                </label>

                <label className="block">
                  <span className="text-[13px] font-medium text-ink">Topic</span>
                  <select
                    value={addTopic}
                    onChange={(event) => setAddTopic(event.target.value)}
                    className={`${inputClass} mt-2`}
                  >
                    {!hasAddTopic && addTopic !== 'general' ? (
                      <option value={addTopic}>{addTopic}</option>
                    ) : null}
                    {topicOptions.map((item) => (
                      <option key={item.slug} value={item.slug}>
                        {item.title}
                      </option>
                    ))}
                    <option value="general">General</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[13px] font-medium text-ink">Prerequisite (optional)</span>
                  <select
                    value={addPrereq}
                    onChange={(event) => setAddPrereq(event.target.value)}
                    className={`${inputClass} mt-2`}
                  >
                    <option value="">None</option>
                    {nodes.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {addError ? <p className="mt-3 text-sm text-red-700">{addError}</p> : null}

              <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <Button type="button" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  data-testid="add-node-submit"
                  disabled={addBusy || addLabel.trim().length < 3}
                  onClick={() => void addNode()}
                >
                  {addBusy ? 'Adding…' : 'Add capability'}
                </Button>
              </div>
            </div>
          </div>
        </Portal>
      ) : null}
    </div>
  )
}

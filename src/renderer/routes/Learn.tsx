import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type {
  GradePayload,
  LessonMessage,
  LessonSessionView,
  LessonWorkspace,
  WritebackProposal
} from '../../shared/learning'
import { PlacementDialog } from '../components/PlacementDialog'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function statusDot(status: string): string {
  if (status === 'passed') return 'bg-emerald-500'
  if (status === 'learning') return 'bg-amber-500'
  if (status === 'skipped') return 'bg-stone-400'
  return 'bg-stone-300'
}

function resultTone(result: GradePayload['result']): string {
  if (result === 'pass') return 'border-emerald-200 bg-emerald-50/70'
  if (result === 'partial') return 'border-amber-200 bg-amber-50/70'
  return 'border-red-200 bg-red-50/70'
}

function MessageBubble({ message }: { message: LessonMessage }): React.JSX.Element {
  if (message.role === 'user') {
    return (
      <div className="mb-4 flex justify-end">
        <div
          data-testid="lesson-message"
          data-role="user"
          className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-4 py-3 text-sm leading-relaxed text-paper"
        >
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid="lesson-message"
      data-role="assistant"
      className="lesson-markdown mb-5 max-w-none"
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {message.content}
      </ReactMarkdown>
    </div>
  )
}

export default function Learn(): React.JSX.Element {
  const slug = useUi((state) => state.activeTopicSlug || state.savedTopic?.slug || '')
  const setRoute = useUi((state) => state.setRoute)

  const [workspace, setWorkspace] = useState<LessonWorkspace | null>(null)
  const [session, setSession] = useState<LessonSessionView | null>(null)
  const [messages, setMessages] = useState<LessonMessage[]>([])
  const [stepId, setStepId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [streaming, setStreaming] = useState('')
  const [busy, setBusy] = useState(false)
  const [input, setInput] = useState('')
  const [showTest, setShowTest] = useState(false)
  const [answer, setAnswer] = useState('')
  const [grading, setGrading] = useState(false)
  const [grade, setGrade] = useState<GradePayload | null>(null)
  const [writeback, setWriteback] = useState<WritebackProposal | null>(null)
  const [writebackApplied, setWritebackApplied] = useState(false)
  const [placementOpen, setPlacementOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [ratingNote, setRatingNote] = useState('')
  const [ratingSaved, setRatingSaved] = useState(false)
  const [savingRating, setSavingRating] = useState(false)
  const [ratingError, setRatingError] = useState<string | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)
  const sessionIdRef = useRef<string | null>(null)
  const loadedSlugRef = useRef('')

  useEffect(() => {
    if (!window.api) return
    return window.api.lessons.onDelta((event) => {
      if (event.sessionId === sessionIdRef.current) {
        setStreaming((current) => current + event.delta)
      }
    })
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, streaming])

  useEffect(() => {
    if (!slug || loadedSlugRef.current === slug) return
    loadedSlugRef.current = slug

    void (async () => {
      if (!window.api) {
        setError('The application bridge is unavailable.')
        setLoading(false)
        return
      }

      try {
        const loaded = await window.api.lessons.workspace(slug)
        if (!loaded) {
          setError('That topic could not be found.')
          setLoading(false)
          return
        }

        setWorkspace(loaded)
        const first =
          loaded.activeStepId ??
          loaded.steps.find((step) => step.status !== 'passed' && step.status !== 'skipped')?.id ??
          loaded.steps[0]?.id ??
          null

        if (first) {
          await openStep(first)
        } else {
          setLoading(false)
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
        setLoading(false)
      }
    })()
    // openStep is stable for this screen's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  async function refreshWorkspace(): Promise<void> {
    if (!window.api) return
    const loaded = await window.api.lessons.workspace(slug)
    if (loaded) setWorkspace(loaded)
  }

  async function begin(sessionId: string): Promise<void> {
    if (!window.api) return
    setBusy(true)
    setStreaming('')
    setError(null)

    try {
      const result = await window.api.lessons.begin(sessionId)
      if (result.ok) {
        setMessages((current) => [...current, result.message])
        void refreshWorkspace()
      } else {
        setError(result.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
      setStreaming('')
    }
  }

  async function openStep(nextStepId: string): Promise<void> {
    if (!window.api) return

    setStepId(nextStepId)
    setLoading(true)
    setError(null)
    setShowTest(false)
    setGrade(null)
    setWriteback(null)
    setWritebackApplied(false)
    setAnswer('')
    setStreaming('')
    setMessages([])
    setRating(0)
    setRatingNote('')
    setRatingSaved(false)
    setRatingError(null)

    try {
      const view = await window.api.lessons.open(slug, nextStepId)
      sessionIdRef.current = view.sessionId
      setSession(view)
      setMessages(view.messages)
      setLoading(false)

      if (view.messages.length === 0) {
        void begin(view.sessionId)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
      setLoading(false)
    }
  }

  async function send(): Promise<void> {
    if (!session || !input.trim() || busy) return

    const content = input.trim()
    const tempId = -Date.now()
    setInput('')
    setBusy(true)
    setError(null)
    setMessages((current) => [
      ...current,
      {
        id: tempId,
        role: 'user',
        content,
        createdAt: new Date().toISOString()
      }
    ])

    try {
      const result = await window.api.lessons.send(session.sessionId, content)
      if (result.ok) {
        setMessages((current) => [
          ...current.filter((message) => message.id !== tempId),
          result.userMessage,
          result.assistantMessage
        ])
        void refreshWorkspace()
      } else {
        setError(result.error.message)
        const view = await window.api.lessons.open(slug, session.step.id)
        sessionIdRef.current = view.sessionId
        setSession(view)
        setMessages(view.messages)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setStreaming('')
      setBusy(false)
    }
  }

  async function submitTest(): Promise<void> {
    if (!session || !answer.trim() || grading) return

    setGrading(true)
    setError(null)

    try {
      const result = await window.api.lessons.grade(session.sessionId, answer)
      if (result.ok) {
        setGrade(result.grade)
        setWriteback(result.writeback)
        setWritebackApplied(false)
        void refreshWorkspace()
      } else {
        setError(result.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setGrading(false)
    }
  }

  async function saveRating(): Promise<void> {
    if (!grade || rating === 0 || savingRating) return

    setSavingRating(true)
    setRatingError(null)

    try {
      const result = await window.api.metrics.rate(grade.metricId, rating, ratingNote)
      if (result.ok) {
        setRatingSaved(true)
      } else {
        setRatingError(result.error)
      }
    } catch (caught) {
      setRatingError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSavingRating(false)
    }
  }

  async function applySuggestions(): Promise<void> {
    if (!writeback) return
    const result = await window.api.lessons.applyWriteback({ topicSlug: slug, proposal: writeback })
    if (result.ok) {
      setWritebackApplied(true)
      setError(null)
    } else {
      setError(result.error)
    }
  }

  const currentStep =
    workspace?.steps.find((step) => step.id === stepId) ?? session?.step ?? null
  const nextStep =
    workspace?.steps.find(
      (step) => step.id !== stepId && step.status !== 'passed' && step.status !== 'skipped'
    ) ?? null
  const progress = workspace?.progress ?? { passed: 0, total: 0 }
  const proposals =
    (writeback?.profileUpdates.length ?? 0) +
    (writeback?.suggestedNodes.length ?? 0) +
    (writeback?.planAdjustments.length ?? 0)

  if (!slug) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <h1 className="font-serif text-3xl text-ink">Choose a topic first</h1>
        <p className="mt-2 text-sm text-muted">
          Open one of your topics on Home, or start a new one.
        </p>
        <Button className="mt-5" variant="primary" onClick={() => setRoute('home')}>
          Back to Home
        </Button>
      </div>
    )
  }

  if (loading && !workspace) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Opening your lesson…</p>
          </div>
        </div>
      </div>
    )
  }

  if (error && !workspace) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6">
          <p className="font-medium text-red-800">Could not open the lesson.</p>
          <p className="mt-2 text-sm text-stone-700">{error}</p>
          <Button className="mt-4" onClick={() => setRoute('home')}>
            Back to Home
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col lg:h-[calc(100vh-6rem)]">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Learn</p>
          <h1 className="mt-1 font-serif text-3xl leading-tight text-ink">
            {workspace?.topic.title ?? 'Lesson'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted">
            {progress.passed} of {progress.total} steps passed
          </p>
          <Button
            type="button"
            data-testid="placement-start"
            disabled={!workspace || workspace.steps.length === 0}
            onClick={() => setPlacementOpen(true)}
          >
            Place me
          </Button>
        </div>
      </header>

      <div className="grid flex-1 gap-4 lg:min-h-0 lg:grid-cols-[210px_minmax(0,1fr)_300px]">
        <aside className="min-h-0 space-y-1 overflow-y-auto rounded-2xl border border-line bg-white/50 p-2">
          {workspace?.steps.map((step) => (
            <button
              key={step.id}
              type="button"
              data-testid="lesson-step"
              disabled={busy}
              onClick={() => void openStep(step.id)}
              className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                step.id === stepId
                  ? 'bg-ink text-paper'
                  : 'text-stone-700 hover:bg-sand/70 disabled:opacity-50'
              }`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot(step.status)}`} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-xs font-medium leading-snug">
                  {step.title}
                </span>
                <span className="block text-[10px] opacity-70">
                  Step {step.position + 1} · {step.status}
                </span>
              </span>
            </button>
          ))}
        </aside>

        <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-line bg-white/60 lg:min-h-0">
          <div className="flex-1 overflow-y-auto p-5">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {streaming ? (
              <div className="lesson-markdown mb-5">
                <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                  {streaming}
                </ReactMarkdown>
                <span className="animate-pulse text-accent">▍</span>
              </div>
            ) : null}

            {busy && !streaming ? (
              <div className="flex items-center gap-2 text-sm text-muted">
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                Preparing the lesson…
              </div>
            ) : null}

            {!busy && !streaming && messages.length === 0 && session ? (
              <div className="text-sm text-muted">
                The lesson has not started.{' '}
                <button
                  type="button"
                  className="text-accent underline"
                  onClick={() => void begin(session.sessionId)}
                >
                  Start teaching
                </button>
              </div>
            ) : null}

            <div ref={bottomRef} />
          </div>

          <div className="border-t border-line p-3">
            <div className="flex items-end gap-2">
              <textarea
                data-testid="lesson-input"
                rows={2}
                value={input}
                disabled={busy || !session}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void send()
                  }
                }}
                placeholder="Ask a question, or say you are ready for the test."
                className={`${inputClass} resize-none`}
              />
              <Button
                type="button"
                variant="primary"
                data-testid="lesson-send"
                disabled={busy || !input.trim() || !session}
                onClick={() => void send()}
                className="mb-0.5"
              >
                Send
              </Button>
            </div>
            <p className="mt-1 text-[11px] text-muted">
              Enter to send · Shift+Enter for a new line
            </p>
          </div>
        </section>

        <aside className="min-h-0 space-y-4 overflow-y-auto">
          <div className="rounded-2xl border border-line bg-white/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              This step
            </p>
            <p className="mt-2 text-sm font-medium leading-snug text-ink">
              {currentStep?.title ?? '—'}
            </p>
            <p className="mt-1 break-all font-mono text-[10px] text-muted">
              {currentStep?.capabilityId ?? ''}
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs text-muted">
              <span className={`h-2 w-2 rounded-full ${statusDot(currentStep?.status ?? 'pending')}`} />
              {currentStep?.status ?? 'pending'}
            </div>
          </div>

          {!grade ? (
            <div className="rounded-2xl border border-line bg-white/60 p-4">
              <p className="text-sm font-medium text-ink">Ready to prove it?</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                The test is short. Answer from memory; the tutor grades against the rubric.
              </p>

              {!showTest ? (
                <Button
                  type="button"
                  variant="primary"
                  data-testid="lesson-test"
                  disabled={busy || !session || messages.length === 0}
                  onClick={() => setShowTest(true)}
                  className="mt-3 w-full"
                >
                  Test me
                </Button>
              ) : (
                <div className="mt-3">
                  <p className="text-sm leading-relaxed text-ink">{currentStep?.test.prompt}</p>
                  <textarea
                    data-testid="lesson-answer"
                    rows={5}
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                    placeholder="Your answer, from memory"
                    className={`${inputClass} mt-3 resize-y`}
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      data-testid="lesson-submit-test"
                      disabled={!answer.trim() || grading}
                      onClick={() => void submitTest()}
                    >
                      {grading ? 'Checking…' : 'Submit answer'}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        setShowTest(false)
                        setAnswer('')
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              data-testid="lesson-result"
              className={`rounded-2xl border p-4 ${resultTone(grade.result)}`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                {grade.result === 'pass'
                  ? 'Passed'
                  : grade.result === 'partial'
                    ? 'Partial'
                    : 'Not yet'}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-stone-800">{grade.feedback}</p>

              {grade.missedPoints.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-stone-700">
                  {grade.missedPoints.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              ) : null}

              {grade.result === 'pass' ? (
                <div className="mt-4">
                  <p className="text-sm font-medium">Step complete.</p>

                  {!ratingSaved ? (
                    <div className="mt-3 rounded-xl border border-line bg-white/70 p-3">
                      <p className="text-xs font-medium text-ink">How was this session?</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        Compared with just asking a chatbot.
                      </p>
                      <div className="mt-2 flex gap-1">
                        {[1, 2, 3, 4, 5].map((value) => (
                          <button
                            key={value}
                            type="button"
                            data-testid={`rating-${value}`}
                            aria-label={`${value} out of 5`}
                            onClick={() => setRating(value)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-medium transition ${
                              rating === value
                                ? 'border-accent bg-accent text-white'
                                : 'border-line bg-white text-stone-600 hover:bg-sand'
                            }`}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                      <textarea
                        data-testid="rating-note"
                        rows={2}
                        value={ratingNote}
                        onChange={(event) => setRatingNote(event.target.value)}
                        placeholder="Optional: what was better or worse than a plain chat?"
                        className={`${inputClass} mt-2 resize-y`}
                      />
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          data-testid="rating-save"
                          disabled={rating === 0 || savingRating}
                          onClick={() => void saveRating()}
                        >
                          {savingRating ? 'Saving…' : 'Save rating'}
                        </Button>
                        {ratingError ? (
                          <span className="text-xs text-red-700">{ratingError}</span>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <p data-testid="rating-saved" className="mt-3 text-xs text-emerald-700">
                      Rating saved.
                    </p>
                  )}

                  {nextStep ? (
                    <Button
                      type="button"
                      variant="primary"
                      data-testid="lesson-continue"
                      onClick={() => void openStep(nextStep.id)}
                      className="mt-3 w-full"
                    >
                      Next: {nextStep.title}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setRoute('home')}
                      className="mt-3 w-full"
                    >
                      Topic complete
                    </Button>
                  )}
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setGrade(null)
                      setAnswer('')
                    }}
                  >
                    Try again
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setGrade(null)
                      setShowTest(false)
                      setAnswer('')
                    }}
                  >
                    Keep learning
                  </Button>
                </div>
              )}
            </div>
          )}

          {writeback && proposals > 0 ? (
            <div
              data-testid="writeback"
              className="rounded-2xl border border-line bg-white/60 p-4"
            >
              <p className="text-sm font-medium text-ink">Suggestions</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Cairn noticed a few things. Nothing is applied without your confirmation.
              </p>
              <ul className="mt-2 space-y-1 text-xs text-stone-700">
                {writeback.suggestedNodes.length > 0 ? (
                  <li>• {writeback.suggestedNodes.length} new capability suggestion(s)</li>
                ) : null}
                {writeback.planAdjustments.length > 0 ? (
                  <li>• {writeback.planAdjustments.length} plan adjustment(s)</li>
                ) : null}
                {writeback.profileUpdates.length > 0 ? (
                  <li>• {writeback.profileUpdates.length} profile update(s)</li>
                ) : null}
              </ul>
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  variant="primary"
                  disabled={writebackApplied}
                  onClick={() => void applySuggestions()}
                >
                  {writebackApplied ? 'Applied' : 'Apply'}
                </Button>
                <Button type="button" onClick={() => setWriteback(null)}>
                  Dismiss
                </Button>
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-sm text-red-800">
              {error}
            </div>
          ) : null}
        </aside>
      </div>

      {placementOpen && workspace ? (
        <PlacementDialog
          topicSlug={workspace.topic.slug}
          topicTitle={workspace.topic.title}
          onClose={() => setPlacementOpen(false)}
          onFinished={() => {
            setPlacementOpen(false)
            void refreshWorkspace()
          }}
        />
      ) : null}
    </div>
  )
}

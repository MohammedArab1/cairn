import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type {
  GradePayload,
  LessonCompleteResult,
  LessonMessage,
  LessonSessionView,
  LessonWorkspace,
  MasteryState,
  SearchSource,
  WritebackProposal
} from '../../shared/learning'
import { MasteryBadge } from '../components/MasteryBadge'
import { PlacementDialog } from '../components/PlacementDialog'
import { SourcesList } from '../components/SourcesList'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function masteryDot(state: MasteryState): string {
  if (state === 'proven') return 'bg-emerald-500'
  if (state === 'practiced') return 'bg-amber-500'
  if (state === 'seen') return 'bg-blue-400'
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
      {message.sources.length > 0 ? (
        <div className="mt-2">
          <SourcesList sources={message.sources} />
        </div>
      ) : null}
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
  const [completion, setCompletion] = useState<LessonCompleteResult | null>(null)
  const [writeback, setWriteback] = useState<WritebackProposal | null>(null)
  const [writebackSources, setWritebackSources] = useState<SearchSource[]>([])
  const [writebackApplied, setWritebackApplied] = useState(false)
  const [placementOpen, setPlacementOpen] = useState(false)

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
    setCompletion(null)
    setWriteback(null)
    setWritebackSources([])
    setWritebackApplied(false)
    setAnswer('')
    setStreaming('')
    setMessages([])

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
        sources: [],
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

  async function submitCheck(): Promise<void> {
    if (!session || !answer.trim() || grading) return

    setGrading(true)
    setError(null)

    try {
      const result = await window.api.lessons.grade(session.sessionId, answer)
      if (result.ok) {
        setGrade(result.grade)
        setWriteback(result.writeback)
        setWritebackSources(result.writebackSources)
        setWritebackApplied(false)
        setCompletion(null)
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

  async function completeLesson(state: MasteryState = 'seen'): Promise<void> {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      const result =
        state === 'seen'
          ? await window.api.lessons.complete(session.sessionId)
          : await window.api.lessons.setMastery(session.sessionId, state)

      if (result.ok) {
        setCompletion(result)
        setGrade(null)
        setWriteback(null)
        setShowTest(false)
        void refreshWorkspace()
      } else {
        setError(result.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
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
  const masteryCounts = workspace?.masteryCounts ?? {
    unknown: 0,
    seen: 0,
    practiced: 0,
    proven: 0
  }
  const currentMastery =
    completion?.masteryState ?? grade?.masteryState ?? currentStep?.masteryState ?? 'unknown'
  const stepStatusLabel =
    currentStep?.status === 'passed'
      ? 'Covered'
      : currentStep?.status === 'learning'
        ? 'In progress'
        : currentStep?.status === 'skipped'
          ? 'Skipped'
          : 'Not started'
  const proposals =
    (writeback?.profileUpdates.length ?? 0) +
    (writeback?.suggestedNodes.length ?? 0) +
    (writeback?.planAdjustments.length ?? 0)

  if (!slug) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <h1 className="font-serif text-3xl text-ink">Choose a lesson first</h1>
        <p className="mt-2 text-sm text-muted">
          Start from your map on Home, or open one of your existing lessons.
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          <p>
            {progress.passed} of {progress.total} covered
          </p>
          <p className="text-xs">
            {masteryCounts.proven} proven · {masteryCounts.practiced} practiced ·{' '}
            {masteryCounts.seen} seen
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

      <div className="grid flex-1 gap-4 lg:min-h-0 lg:grid-cols-[210px_minmax(0,1fr)_320px]">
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
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${masteryDot(step.masteryState)}`}
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-xs font-medium leading-snug">
                  {step.title}
                </span>
                <span className="block text-[10px] capitalize opacity-70">
                  {step.masteryState === 'unknown' ? 'not started' : step.masteryState}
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
                placeholder="Ask a question, or say you are ready to finish."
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
            <div className="mt-3 flex items-center gap-2 text-xs text-muted">
              <MasteryBadge state={currentMastery} />
              <span>{stepStatusLabel}</span>
            </div>
          </div>

          {!grade ? (
            <div className="rounded-2xl border border-line bg-white/60 p-4">
              {completion ? (
                <div data-testid="lesson-complete">
                  <p className="text-sm font-medium text-ink">Lesson covered.</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Recorded as <strong className="capitalize">{completion.masteryState}</strong>
                    {completion.masteryState === 'seen'
                      ? '. It will be used as context, not skipped.'
                      : '. It can be skipped in future lessons.'}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {nextStep ? (
                      <Button
                        type="button"
                        variant="primary"
                        data-testid="lesson-continue"
                        onClick={() => void openStep(nextStep.id)}
                      >
                        Next: {nextStep.title}
                      </Button>
                    ) : (
                      <Button type="button" variant="primary" onClick={() => setRoute('home')}>
                        Back to map
                      </Button>
                    )}
                    {completion.masteryState === 'seen' ? (
                      <Button
                        type="button"
                        onClick={() => {
                          setCompletion(null)
                          setShowTest(true)
                        }}
                      >
                        Check it instead
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : showTest ? (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                    Optional check
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-ink">
                    {currentStep?.test.prompt}
                  </p>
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
                      onClick={() => void submitCheck()}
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
                  <button
                    type="button"
                    className="mt-3 text-xs text-stone-500 underline hover:text-ink"
                    onClick={() => void completeLesson('seen')}
                  >
                    Skip the check and mark as seen
                  </button>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium text-ink">Finish this lesson</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Checking is optional. Mark it as seen and keep moving, or show yourself that it
                    stuck.
                  </p>

                  <div className="mt-3 grid gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      data-testid="lesson-mark-seen"
                      disabled={busy || !session || messages.length === 0}
                      onClick={() => void completeLesson('seen')}
                    >
                      Mark as seen and continue
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        disabled={busy || !session || messages.length === 0}
                        onClick={() => void completeLesson('practiced')}
                      >
                        Practiced
                      </Button>
                      <Button
                        type="button"
                        disabled={busy || !session || messages.length === 0}
                        onClick={() => void completeLesson('proven')}
                      >
                        Proven
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Proven means the tutor will skip it in future lessons. Use it when you could
                    explain or use this without notes.
                  </p>
                  <Button
                    type="button"
                    data-testid="lesson-test"
                    disabled={busy || !session || messages.length === 0}
                    onClick={() => setShowTest(true)}
                    className="mt-3 w-full"
                  >
                    Check my understanding
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div
              data-testid="lesson-result"
              className={`rounded-2xl border p-4 ${resultTone(grade.result)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                  {grade.result === 'pass'
                    ? 'Passed'
                    : grade.result === 'partial'
                      ? 'Partly there'
                      : 'Not yet'}
                </p>
                <MasteryBadge state={grade.masteryState} />
              </div>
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
                  <p className="text-sm font-medium">Step covered.</p>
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
                      Back to map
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
              {writebackSources.length > 0 ? (
                <div className="mt-2">
                  <SourcesList sources={writebackSources} />
                </div>
              ) : null}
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

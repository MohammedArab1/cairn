import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type {
  ProfileChatMessage,
  ProfileProposal,
  ProfileSnapshot,
  ProfileVerificationGrade,
  ProfileVerificationQuestion
} from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

const GREETING = `I’m Cairn. I keep a map of what you can already do so lessons start in the right place, and I don’t reteach what you already know.

Tell me what you work on and what you’re trying to get better at. I’ll ask a few follow-ups, then show you the map I’d add. Nothing is saved until you approve it.`

const MAX_TURNS = 8
const MIN_TURNS = 2

type Mode = 'loading' | 'idle' | 'chat' | 'preview' | 'verify' | 'done'

interface Selection {
  background: Set<number>
  goals: Set<number>
  capabilities: Set<string>
}

interface AppliedSummary {
  added: number
  merged: number
  warning: string | null
  summary: string
}

function requestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function greeting(): ProfileChatMessage[] {
  return [{ role: 'assistant', content: GREETING }]
}

function selectAll(proposal: ProfileProposal): Selection {
  return {
    background: new Set(proposal.background.map((_, index) => index)),
    goals: new Set(proposal.goals.map((_, index) => index)),
    capabilities: new Set(
      proposal.areas.flatMap((area, areaIndex) =>
        area.capabilities.map((_, capabilityIndex) => `${areaIndex}:${capabilityIndex}`)
      )
    )
  }
}

function toggle<T>(values: Set<T>, value: T): Set<T> {
  const next = new Set(values)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

function filteredProposal(proposal: ProfileProposal, selection: Selection): ProfileProposal {
  return {
    ...proposal,
    background: proposal.background.filter((_, index) => selection.background.has(index)),
    goals: proposal.goals.filter((_, index) => selection.goals.has(index)),
    areas: proposal.areas
      .map((area, areaIndex) => ({
        ...area,
        capabilities: area.capabilities.filter((_, capabilityIndex) =>
          selection.capabilities.has(`${areaIndex}:${capabilityIndex}`)
        )
      }))
      .filter((area) => area.capabilities.length > 0)
  }
}

function hasSelection(selection: Selection): boolean {
  return (
    selection.background.size > 0 ||
    selection.goals.size > 0 ||
    selection.capabilities.size > 0
  )
}

function ClaimBadge({ claim }: { claim: 'pass' | 'partial' | 'fail' }): React.JSX.Element {
  const tone =
    claim === 'pass'
      ? 'bg-emerald-100 text-emerald-800'
      : claim === 'partial'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-red-100 text-red-800'
  const label = claim === 'pass' ? 'regular use' : claim === 'partial' ? 'shaky' : 'gap'

  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] ${tone}`}>
      {label}
    </span>
  )
}

function ProfileSummary({ snapshot }: { snapshot: ProfileSnapshot | null }): React.JSX.Element | null {
  if (!snapshot) return null

  return (
    <section className="rounded-2xl border border-line bg-white/60 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            Current map
          </p>
          <h2 className="mt-1 font-serif text-xl text-ink">
            {snapshot.name ? `${snapshot.name}’s background` : 'Your background'}
          </h2>
        </div>
        <p className="text-xs text-muted">
          {snapshot.capabilityCount} capabilities · {snapshot.claimedCount} claims not yet checked
        </p>
      </div>

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
            Background
          </p>
          {snapshot.background.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-stone-700">
              {snapshot.background.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Nothing recorded yet.</p>
          )}
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Goals</p>
          {snapshot.goals.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-stone-700">
              {snapshot.goals.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Nothing recorded yet.</p>
          )}
        </div>
      </div>
    </section>
  )
}

function ChatBubble({ message }: { message: ProfileChatMessage }): React.JSX.Element {
  if (message.role === 'user') {
    return (
      <div className="mb-4 flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-4 py-3 text-sm leading-relaxed text-paper">
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="lesson-markdown mb-5 max-w-none" data-testid="profile-assistant">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {message.content}
      </ReactMarkdown>
    </div>
  )
}

export default function Profile(): React.JSX.Element {
  const setRoute = useUi((state) => state.setRoute)
  const [mode, setMode] = useState<Mode>('loading')
  const [snapshot, setSnapshot] = useState<ProfileSnapshot | null>(null)
  const [messages, setMessages] = useState<ProfileChatMessage[]>(greeting)
  const [input, setInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [streaming, setStreaming] = useState('')
  const [chatError, setChatError] = useState<string | null>(null)
  const [captureBusy, setCaptureBusy] = useState(false)
  const [proposal, setProposal] = useState<ProfileProposal | null>(null)
  const [checkBusy, setCheckBusy] = useState(false)
  const [verificationOnly, setVerificationOnly] = useState(false)
  const [selection, setSelection] = useState<Selection>({
    background: new Set<number>(),
    goals: new Set<number>(),
    capabilities: new Set<string>()
  })
  const [applyBusy, setApplyBusy] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [applied, setApplied] = useState<AppliedSummary | null>(null)
  const [questions, setQuestions] = useState<ProfileVerificationQuestion[]>([])
  const [verifyIndex, setVerifyIndex] = useState(0)
  const [verifyAnswer, setVerifyAnswer] = useState('')
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [verifyGrade, setVerifyGrade] = useState<ProfileVerificationGrade | null>(null)
  const [verifyResults, setVerifyResults] = useState<
    Array<{ label: string; result: 'pass' | 'partial' | 'fail' | null }>
  >([])
  const requestIdRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const userTurns = messages.filter((message) => message.role === 'user').length
  const currentQuestion = questions[verifyIndex] ?? null

  useEffect(() => {
    if (!window.api) {
      setChatError('The application bridge is unavailable.')
      setMode('idle')
      return
    }

    let cancelled = false
    void window.api.profile
      .get()
      .then((next) => {
        if (cancelled) return
        setSnapshot(next)
        const empty =
          next.background.length === 0 && next.goals.length === 0
        setMode(empty ? 'chat' : 'idle')
        if (empty) setMessages(greeting())
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setChatError(caught instanceof Error ? caught.message : String(caught))
        setMode('idle')
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!window.api) return
    return window.api.profile.onDelta((event) => {
      if (event.requestId === requestIdRef.current) {
        setStreaming((current) => current + event.delta)
      }
    })
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, streaming, verifyIndex, verifyGrade])

  async function refreshSnapshot(): Promise<void> {
    if (!window.api) return
    try {
      setSnapshot(await window.api.profile.get())
    } catch {
      // The summary is not critical to the current screen.
    }
  }

  function startChat(): void {
    setMessages(greeting())
    setInput('')
    setStreaming('')
    setChatError(null)
    setCaptureBusy(false)
    setProposal(null)
    setCheckBusy(false)
    setVerificationOnly(false)
    setSelection({
      background: new Set<number>(),
      goals: new Set<number>(),
      capabilities: new Set<string>()
    })
    setApplyError(null)
    setApplied(null)
    setQuestions([])
    setVerifyIndex(0)
    setVerifyAnswer('')
    setVerifyGrade(null)
    setVerifyResults([])
    setMode('chat')
  }

  async function send(): Promise<void> {
    const question = input.trim()
    if (!question || chatBusy || captureBusy || userTurns >= MAX_TURNS) return

    const id = requestId()
    requestIdRef.current = id
    const history = messages.map(({ role, content }) => ({ role, content }))

    setMessages((current) => [...current, { role: 'user', content: question }])
    setInput('')
    setChatBusy(true)
    setStreaming('')
    setChatError(null)

    try {
      const result = await window.api.profile.chat({
        requestId: id,
        messages: history,
        question
      })

      if (result.ok) {
        setMessages((current) => [
          ...current,
          { role: 'assistant', content: result.message }
        ])
      } else {
        setChatError(result.error.message)
      }
    } catch (caught) {
      setChatError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setStreaming('')
      setChatBusy(false)
      requestIdRef.current = null
    }
  }

  async function buildMap(): Promise<void> {
    if (captureBusy || userTurns < MIN_TURNS) return

    setCaptureBusy(true)
    setChatError(null)

    try {
      const result = await window.api.profile.capture({ messages })
      if (result.ok) {
        setProposal(result.proposal)
        setSelection(selectAll(result.proposal))
        setMode('preview')
      } else {
        setChatError(result.error.message)
      }
    } catch (caught) {
      setChatError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setCaptureBusy(false)
    }
  }

  async function applyMap(): Promise<void> {
    if (!proposal || applyBusy || !hasSelection(selection)) return

    setApplyBusy(true)
    setApplyError(null)

    try {
      const result = await window.api.profile.apply({
        proposal: filteredProposal(proposal, selection)
      })

      if (!result.ok) {
        setApplyError(result.error)
        return
      }

      setSnapshot(result.profile)
      setVerificationOnly(false)
      setApplied({
        added: result.added,
        merged: result.merged,
        warning: result.warning,
        summary: proposal.summary
      })
      setQuestions(result.verification)
      setVerifyResults(
        result.verification.map((question) => ({ label: question.label, result: null }))
      )
      setVerifyIndex(0)
      setVerifyAnswer('')
      setVerifyGrade(null)
      setVerifyError(null)
      setMode(result.verification.length > 0 ? 'verify' : 'done')
    } catch (caught) {
      setApplyError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setApplyBusy(false)
    }
  }

  async function startExistingVerification(): Promise<void> {
    if (checkBusy) return
    setCheckBusy(true)
    setChatError(null)

    try {
      const result = await window.api.profile.prepareVerification()
      if (!result.ok) {
        setChatError(result.error)
        return
      }
      if (result.questions.length === 0) {
        setChatError('There are no testable claims waiting for a check right now.')
        return
      }

      setVerificationOnly(true)
      setApplied(null)
      setQuestions(result.questions)
      setVerifyResults(
        result.questions.map((question) => ({ label: question.label, result: null }))
      )
      setVerifyIndex(0)
      setVerifyAnswer('')
      setVerifyGrade(null)
      setVerifyError(null)
      setMode('verify')
    } catch (caught) {
      setChatError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setCheckBusy(false)
    }
  }

  async function submitVerification(): Promise<void> {
    if (!currentQuestion || verifyBusy || !verifyAnswer.trim()) return

    setVerifyBusy(true)
    setVerifyError(null)

    try {
      const result = await window.api.profile.gradeVerification({
        nodeId: currentQuestion.nodeId,
        prompt: currentQuestion.prompt,
        rubric: currentQuestion.rubric,
        answer: verifyAnswer
      })

      if (result.ok) {
        setVerifyGrade(result.grade)
        setVerifyResults((current) =>
          current.map((item, index) =>
            index === verifyIndex ? { ...item, result: result.grade.result } : item
          )
        )
      } else {
        setVerifyError(result.error.message)
      }
    } catch (caught) {
      setVerifyError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setVerifyBusy(false)
    }
  }

  async function finishVerification(): Promise<void> {
    await refreshSnapshot()
    setMode('done')
  }

  function nextVerification(): void {
    if (verifyIndex + 1 >= questions.length) {
      void finishVerification()
      return
    }
    setVerifyIndex((current) => current + 1)
    setVerifyAnswer('')
    setVerifyGrade(null)
    setVerifyError(null)
  }

  function skipVerification(): void {
    setVerifyGrade(null)
    setVerifyError(null)
    nextVerification()
  }

  const passed = verifyResults.filter((item) => item.result === 'pass').length
  const partial = verifyResults.filter((item) => item.result === 'partial').length
  const failed = verifyResults.filter((item) => item.result === 'fail').length
  const skipped = verifyResults.filter((item) => item.result === null).length
  const selectedForVerification = proposal
    ? proposal.areas.reduce(
        (sum, area, areaIndex) =>
          sum +
          area.capabilities.filter(
            (capability, capabilityIndex) =>
              capability.claim !== 'fail' &&
              selection.capabilities.has(`${areaIndex}:${capabilityIndex}`)
          ).length,
        0
      )
    : 0

  const title =
    mode === 'chat'
      ? 'Tell me about your work'
      : mode === 'preview'
        ? 'Review the map'
        : mode === 'verify'
          ? 'Check what you claimed'
          : mode === 'done'
            ? 'Your map is updated'
            : 'What Cairn knows about you'

  const description =
    mode === 'chat'
      ? 'A few questions about what you do, what you have built, and what you still avoid. Nothing is saved until you approve the map.'
      : mode === 'preview'
        ? 'Remove anything wrong before it is saved. The strongest remaining claims will be checked automatically.'
        : mode === 'verify'
          ? 'Answer from memory. These checks become placement evidence, not self-reports.'
          : mode === 'done'
            ? 'The interview is in your profile and the checked claims now have evidence behind them.'
            : 'A short interview seeds the map. Then Cairn checks the claims worth checking, so a job title never becomes proof of knowledge.'

  return (
    <div>
      <PageHeader
        eyebrow="Profile"
        title={title}
        description={description}
      >
        {mode === 'idle' || mode === 'chat' ? (
          <Button
            type="button"
            data-testid="profile-start"
            disabled={chatBusy || captureBusy}
            onClick={startChat}
          >
            {mode === 'chat' ? 'Start over' : 'Add another area'}
          </Button>
        ) : null}
      </PageHeader>

      {mode === 'loading' ? (
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
            <p className="text-sm text-muted">Reading your profile…</p>
          </div>
        </div>
      ) : null}

      {mode === 'idle' ? (
        <div className="space-y-6">
          <ProfileSummary snapshot={snapshot} />
          {chatError ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
              {chatError}
            </div>
          ) : null}
          {snapshot && snapshot.claimedCount > 0 ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
              <p className="text-sm font-medium text-amber-900">
                {snapshot.claimedCount} claim{snapshot.claimedCount === 1 ? '' : 's'} still{' '}
                {snapshot.claimedCount === 1 ? 'has' : 'have'} no check.
              </p>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-amber-900/80">
                These came from interviews, Quick Ask, or manual entries. Cairn can test up to five
                of them now and record the result as evidence.
              </p>
              <Button
                type="button"
                data-testid="profile-check-claims"
                className="mt-3"
                disabled={checkBusy}
                onClick={() => void startExistingVerification()}
              >
                {checkBusy ? 'Preparing checks…' : 'Run automatic checks'}
              </Button>
            </div>
          ) : null}
          <div className="rounded-2xl border border-line bg-white/60 p-6">
            <h2 className="font-serif text-xl text-ink">Add another part of your background</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              The interview is optional and repeatable. Cairn will ask about one area, propose
              capabilities, and verify the strongest claims before treating them as evidence.
            </p>
            <Button
              type="button"
              variant="primary"
              data-testid="profile-add-area"
              className="mt-4"
              onClick={startChat}
            >
              Start an interview
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'chat' ? (
        <div className="space-y-5">
          {snapshot && snapshot.background.length > 0 ? <ProfileSummary snapshot={snapshot} /> : null}

          <div className="rounded-2xl border border-line bg-white/60">
            <div className="max-h-[52vh] min-h-[340px] overflow-y-auto p-5">
              {messages.map((message, index) => (
                <ChatBubble key={`${message.role}-${index}`} message={message} />
              ))}

              {streaming ? (
                <div className="lesson-markdown mb-5">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                    {streaming}
                  </ReactMarkdown>
                  <span className="animate-pulse text-accent">▍</span>
                </div>
              ) : null}

              {chatBusy && !streaming ? (
                <div className="flex items-center gap-2 text-sm text-muted">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                  Thinking…
                </div>
              ) : null}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-line p-3">
              <div className="flex items-end gap-2">
                <textarea
                  data-testid="profile-input"
                  rows={2}
                  maxLength={4000}
                  value={input}
                  disabled={chatBusy || captureBusy || userTurns >= MAX_TURNS}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                  placeholder={
                    userTurns >= MAX_TURNS
                      ? 'That is enough for now — build the map.'
                      : 'Tell Cairn about your work, projects, or what you want to learn.'
                  }
                  className={`${inputClass} resize-none`}
                />
                <Button
                  type="button"
                  variant="primary"
                  data-testid="profile-send"
                  disabled={chatBusy || captureBusy || !input.trim() || userTurns >= MAX_TURNS}
                  onClick={() => void send()}
                >
                  Send
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted">
                  {userTurns < MIN_TURNS
                    ? `A little more context first — ${MIN_TURNS} answers minimum.`
                    : userTurns >= MAX_TURNS
                      ? 'You have given enough detail. Build the map when ready.'
                      : `Answer ${userTurns} of up to ${MAX_TURNS}. You can stop at any point.`}
                </p>
                <Button
                  type="button"
                  data-testid="profile-build"
                  disabled={chatBusy || captureBusy || userTurns < MIN_TURNS}
                  onClick={() => void buildMap()}
                >
                  {captureBusy ? 'Reading the interview…' : 'Build my map'}
                </Button>
              </div>
            </div>
          </div>

          {chatError ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
              {chatError}
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'preview' && proposal ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-line bg-sand/40 p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Review before saving
            </p>
            <p className="mt-1 text-sm leading-relaxed text-stone-700">
              {proposal.summary || 'Cairn built this map from your answers.'}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Claims are saved as self-reports first. After saving, Cairn automatically checks up to
              five of the strongest claims with a short answer test.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-white/60 p-5">
            <h2 className="font-serif text-xl text-ink">Profile details</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Background
                </p>
                {proposal.background.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">No background facts proposed.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {proposal.background.map((fact, index) => (
                      <label
                        key={`${fact}-${index}`}
                        className="flex items-start gap-2 text-sm text-stone-700"
                      >
                        <input
                          type="checkbox"
                          checked={selection.background.has(index)}
                          onChange={() =>
                            setSelection((current) => ({
                              ...current,
                              background: toggle(current.background, index)
                            }))
                          }
                          className="mt-0.5 h-4 w-4 rounded border-line accent-accent"
                        />
                        <span>{fact}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Goals
                </p>
                {proposal.goals.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">No goals proposed.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {proposal.goals.map((goal, index) => (
                      <label
                        key={`${goal}-${index}`}
                        className="flex items-start gap-2 text-sm text-stone-700"
                      >
                        <input
                          type="checkbox"
                          checked={selection.goals.has(index)}
                          onChange={() =>
                            setSelection((current) => ({
                              ...current,
                              goals: toggle(current.goals, index)
                            }))
                          }
                          className="mt-0.5 h-4 w-4 rounded border-line accent-accent"
                        />
                        <span>{goal}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {proposal.areas.length === 0 ? (
            <div className="rounded-2xl border border-line bg-white/60 p-5">
              <p className="text-sm text-muted">
                The interview did not contain enough specific material to propose capabilities.
              </p>
            </div>
          ) : null}

          {proposal.areas.map((area, areaIndex) => (
            <div key={`${area.title}-${areaIndex}`} className="rounded-2xl border border-line bg-white/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-xl text-ink">{area.title}</h2>
                <p className="text-xs text-muted">
                  {area.capabilities.filter((_, index) =>
                    selection.capabilities.has(`${areaIndex}:${index}`)
                  ).length}{' '}
                  of {area.capabilities.length} selected
                </p>
              </div>
              <div className="mt-3 space-y-2">
                {area.capabilities.map((capability, capabilityIndex) => {
                  const key = `${areaIndex}:${capabilityIndex}`
                  return (
                    <label
                      key={key}
                      className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                        selection.capabilities.has(key)
                          ? 'border-line bg-white'
                          : 'border-line/60 bg-sand/30 opacity-60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selection.capabilities.has(key)}
                        onChange={() =>
                          setSelection((current) => ({
                            ...current,
                            capabilities: toggle(current.capabilities, key)
                          }))
                        }
                        className="mt-1 h-4 w-4 shrink-0 rounded border-line accent-accent"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium leading-snug text-ink">
                            {capability.label}
                          </span>
                          <ClaimBadge claim={capability.claim} />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {capability.evidence}
                        </p>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <Button
              type="button"
              variant="primary"
              data-testid="profile-apply"
              disabled={applyBusy || !hasSelection(selection)}
              onClick={() => void applyMap()}
            >
              {applyBusy ? 'Saving and preparing checks…' : 'Save map and verify'}
            </Button>
            <Button type="button" onClick={() => setMode('chat')}>
              Back to interview
            </Button>
            <span className="text-xs text-muted">
              {selectedForVerification > 0
                ? `${Math.min(5, selectedForVerification)} claim${
                    Math.min(5, selectedForVerification) === 1 ? '' : 's'
                  } will be checked automatically.`
                : 'No testable claims selected, so there is nothing to check.'}
            </span>
          </div>

          {applyError ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
              {applyError}
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'verify' && currentQuestion ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-line bg-sand/40 p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Automatic verification
            </p>
            <p className="mt-1 text-sm leading-relaxed text-stone-700">
              Check {verifyIndex + 1} of {questions.length}. Answer from memory; this becomes
              placement evidence, not a self-report.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-white/60 p-6">
            <p className="text-xs text-muted">{currentQuestion.nodeId}</p>
            <h2 className="mt-1 font-serif text-2xl leading-snug text-ink">
              {currentQuestion.label}
            </h2>
            <p className="mt-4 text-sm font-medium leading-relaxed text-ink">
              {currentQuestion.prompt}
            </p>

            {!verifyGrade ? (
              <>
                <textarea
                  data-testid="profile-verify-answer"
                  rows={5}
                  maxLength={6000}
                  value={verifyAnswer}
                  disabled={verifyBusy}
                  onChange={(event) => setVerifyAnswer(event.target.value)}
                  placeholder="Answer from memory. No notes, no hints."
                  className={`${inputClass} mt-3 resize-y`}
                />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="primary"
                    data-testid="profile-verify-submit"
                    disabled={verifyBusy || !verifyAnswer.trim()}
                    onClick={() => void submitVerification()}
                  >
                    {verifyBusy ? 'Checking…' : 'Submit answer'}
                  </Button>
                  <Button type="button" onClick={skipVerification}>
                    Skip this check
                  </Button>
                </div>
              </>
            ) : (
              <div className="mt-4">
                <div
                  data-testid="profile-verify-result"
                  className={`rounded-2xl border p-4 ${
                    verifyGrade.result === 'pass'
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : verifyGrade.result === 'partial'
                        ? 'border-amber-200 bg-amber-50/70'
                        : 'border-red-200 bg-red-50/70'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">
                    {verifyGrade.result === 'pass'
                      ? 'Passed'
                      : verifyGrade.result === 'partial'
                        ? 'Partly there'
                        : 'Not supported yet'}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-stone-800">
                    {verifyGrade.feedback}
                  </p>
                  {verifyGrade.missedPoints.length > 0 ? (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-stone-700">
                      {verifyGrade.missedPoints.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="primary"
                  data-testid="profile-verify-next"
                  className="mt-4"
                  onClick={nextVerification}
                >
                  {verifyIndex + 1 >= questions.length ? 'Finish checks' : 'Next check'}
                </Button>
              </div>
            )}

            {questions.length > 1 && verifyIndex + 1 < questions.length ? (
              <button
                type="button"
                onClick={() => void finishVerification()}
                className="mt-3 text-xs text-stone-500 underline hover:text-ink"
              >
                Skip remaining
              </button>
            ) : null}

            {verifyError ? (
              <p className="mt-3 text-sm text-red-700">{verifyError}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {mode === 'done' ? (
        <div className="space-y-6">
          <div
            data-testid="profile-done"
            className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6"
          >
            <p className="font-serif text-2xl text-ink">
              {verificationOnly
                ? passed + partial + failed > 0
                  ? 'Checks recorded.'
                  : 'No checks completed yet.'
                : 'Your map is updated.'}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">
              {verificationOnly
                ? passed + partial + failed > 0
                  ? 'The checked claims now have evidence behind them.'
                  : 'Nothing was recorded. The claims are still waiting for a check.'
                : applied
                  ? `${applied.added} new capabilities added, ${applied.merged} merged into what was already there.`
                  : 'The interview has been saved.'}
            </p>
            {!verificationOnly && applied?.summary ? (
              <p className="mt-2 text-sm leading-relaxed text-muted">{applied.summary}</p>
            ) : null}

            {questions.length > 0 ? (
              <p className="mt-3 text-sm text-stone-700">
                Checks: {passed} passed · {partial} partial · {failed} failed · {skipped} skipped.
              </p>
            ) : (
              <p className="mt-3 text-sm text-muted">
                No claims were selected for automatic verification.
              </p>
            )}

            {applied?.warning ? (
              <p className="mt-3 text-xs text-amber-800">
                Verification could not be prepared: {applied.warning}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="primary"
                data-testid="profile-open-knowledge"
                onClick={() => setRoute('knowledge')}
              >
                Open knowledge
              </Button>
              <Button type="button" onClick={startChat}>
                Add another area
              </Button>
              <Button type="button" onClick={() => setMode('idle')}>
                Back to profile
              </Button>
            </div>
          </div>

          <ProfileSummary snapshot={snapshot} />
        </div>
      ) : null}
    </div>
  )
}

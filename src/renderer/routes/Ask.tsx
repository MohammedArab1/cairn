import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type { QuickAdded, QuickAskMessage } from '../../shared/learning'
import { PageHeader } from '../components/PageHeader'
import { SourcesList } from '../components/SourcesList'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

function requestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function MessageBubble({ message }: { message: QuickAskMessage }): React.JSX.Element {
  if (message.role === 'user') {
    return (
      <div className="mb-4 flex justify-end">
        <div
          data-testid="ask-message"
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
      data-testid="ask-message"
      data-role="assistant"
      className="lesson-markdown mb-5 max-w-none"
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {message.content}
      </ReactMarkdown>
      {message.sources && message.sources.length > 0 ? (
        <div className="mt-2">
          <SourcesList sources={message.sources} />
        </div>
      ) : null}
    </div>
  )
}

export default function Ask(): React.JSX.Element {
  const setRoute = useUi((state) => state.setRoute)
  const [messages, setMessages] = useState<QuickAskMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [streaming, setStreaming] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<QuickAdded[]>([])
  const requestIdRef = useRef<string | null>(null)
  const chatGeneration = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.api) return
    return window.api.quick.onDelta((event) => {
      if (event.requestId === requestIdRef.current) {
        setStreaming((current) => current + event.delta)
      }
    })
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, streaming])

  async function send(): Promise<void> {
    const question = input.trim()
    if (!question || busy) return

    const id = requestId()
    requestIdRef.current = id
    const history = messages.map(({ role, content }) => ({ role, content }))

    setMessages((current) => [...current, { role: 'user', content: question }])
    setInput('')
    setBusy(true)
    setStreaming('')
    setError(null)

    try {
      const result = await window.api.quick.ask({
        requestId: id,
        messages: history,
        question
      })

      if (result.ok) {
        setMessages((current) => [
          ...current,
          { role: 'assistant', content: result.message, sources: result.sources }
        ])

        const generation = chatGeneration.current
        void window.api.quick
          .capture({ question, answer: result.message })
          .then((items) => {
            if (generation !== chatGeneration.current || items.length === 0) return
            setAdded((current) => {
              const seen = new Set(current.map((item) => item.id))
              return [...current, ...items.filter((item) => !seen.has(item.id))]
            })
          })
          .catch(() => undefined)
      } else {
        setError(result.error.message)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setStreaming('')
      setBusy(false)
      requestIdRef.current = null
    }
  }

  function newChat(): void {
    chatGeneration.current += 1
    setMessages([])
    setInput('')
    setStreaming('')
    setError(null)
    setAdded([])
  }

  return (
    <div>
      <PageHeader
        eyebrow="Ask"
        title="Ask anything"
        description="A direct answer, no plan and no test. What you ask about is added to your knowledge graph as seen, not as known."
      >
        <Button type="button" data-testid="ask-new" disabled={busy || messages.length === 0} onClick={newChat}>
          New chat
        </Button>
      </PageHeader>

      {messages.length === 0 && !busy ? (
        <div className="rounded-2xl border border-line bg-white/60 p-8">
          <p className="font-serif text-2xl text-ink">A direct answer, without the lesson machinery.</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Ask what you want. Cairn answers, lets you keep asking, and quietly records the
            territory as a seen topic in your graph.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              'What is a monad?',
              'Why is the sky blue?',
              'What is the Dhu al-Qarnayn debate?'
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setInput(prompt)}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-sm text-stone-700 transition hover:border-stone-300 hover:bg-sand/50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-6 rounded-2xl border border-line bg-white/60">
        <div className="max-h-[calc(100vh-22rem)] min-h-[320px] overflow-y-auto p-5">
          {messages.map((message, index) => (
            <MessageBubble key={`${message.role}-${index}`} message={message} />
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
              Thinking…
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>

        <div className="border-t border-line p-3">
          <div className="flex items-end gap-2">
            <textarea
              data-testid="ask-input"
              rows={2}
              value={input}
              disabled={busy}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void send()
                }
              }}
              placeholder="Ask anything. No plan, no test."
              className={`${inputClass} resize-none`}
            />
            <Button
              type="button"
              variant="primary"
              data-testid="ask-send"
              disabled={busy || !input.trim()}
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
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {added.length > 0 ? (
        <div
          data-testid="ask-added"
          className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900"
        >
          <span>
            Added to your knowledge graph as seen:{' '}
            {added.map((item) => item.label).join(' · ')}
          </span>
          <Button
            type="button"
            onClick={() => setRoute('knowledge')}
            className="ml-auto"
          >
            Open knowledge
          </Button>
        </div>
      ) : null}
    </div>
  )
}

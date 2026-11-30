import { useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Button, inputClass } from '../components/ui'
import { useUi } from '../lib/ui'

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

export default function Home(): React.JSX.Element {
  const [topic, setTopic] = useState('')
  const startTopic = useUi((state) => state.startTopic)

  return (
    <div>
      <PageHeader
        eyebrow="Home"
        title="What do you want to learn?"
        description="Name a topic. Cairn will ask three short questions, build a plan of small steps, and test you at each step."
      />

      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (topic.trim()) startTopic(topic.trim())
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <input
          autoFocus
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder="e.g. the Dhu al-Qarnayn debate, list comprehensions, the Ottoman tax system"
          className={`${inputClass} sm:flex-1`}
        />
        <Button type="submit" variant="primary" disabled={!topic.trim()} className="sm:px-6">
          Start
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted">Press Enter to start. You can edit the plan before learning.</p>

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        <Stat label="Due for review" value="0" note="Nothing scheduled yet" />
        <Stat label="Capabilities" value="0" note="The graph fills as you learn" />
        <Stat label="Suggestions" value="—" note="Arrives after the first topic" />
      </div>

      <div className="mt-10 rounded-2xl border border-line bg-white/50 p-6">
        <h2 className="font-serif text-xl text-ink">Phase 0 is running</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          The shell, database, provider connection, and settings work. Planning arrives in Phase 2, the
          lesson loop in Phase 3, and the knowledge graph in Phase 5.
        </p>
      </div>
    </div>
  )
}

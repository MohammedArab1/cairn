import { PageHeader } from './PageHeader'

export function Placeholder({
  phase,
  title,
  description
}: {
  phase: number
  title: string
  description: string
}): React.JSX.Element {
  return (
    <div>
      <PageHeader eyebrow={`Phase ${phase}`} title={title} description={description} />
      <div className="rounded-2xl border border-dashed border-line bg-white/40 p-10 text-center">
        <p className="text-sm text-muted">This screen is scaffolded. It is built in Phase {phase}.</p>
      </div>
    </div>
  )
}

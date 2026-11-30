import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui'
import { useUi } from '../lib/ui'

export default function Learn(): React.JSX.Element {
  const savedTopic = useUi((state) => state.savedTopic)
  const setRoute = useUi((state) => state.setRoute)

  return (
    <div>
      <PageHeader
        eyebrow="Phase 3"
        title="Learn"
        description={
          savedTopic
            ? `“${savedTopic.title}” is saved with ${savedTopic.stepCount} steps. The lesson loop arrives in Phase 3.`
            : 'The lesson loop arrives in Phase 3.'
        }
      />
      <div className="rounded-2xl border border-dashed border-line bg-white/40 p-10 text-center">
        <p className="text-sm text-muted">
          This screen is scaffolded. It is built in Phase 3.
        </p>
        <Button className="mt-4" type="button" onClick={() => setRoute('home')}>
          Back to Home
        </Button>
      </div>
    </div>
  )
}

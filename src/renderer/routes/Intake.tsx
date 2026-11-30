import { Placeholder } from '../components/Placeholder'
import { useUi } from '../lib/ui'

export default function Intake(): React.JSX.Element {
  const topic = useUi((state) => state.topic)

  return (
    <Placeholder
      phase={2}
      title="Build a plan"
      description={
        topic
          ? `Cairn will ask three questions about “${topic}”, then propose a short plan. That arrives in Phase 2.`
          : 'Cairn will ask three questions, then propose a short plan. That arrives in Phase 2.'
      }
    />
  )
}

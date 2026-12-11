import type { MasteryState } from '../../shared/learning'

const LABELS: Record<MasteryState, string> = {
  unknown: 'Unknown',
  seen: 'Seen',
  practiced: 'Practiced',
  proven: 'Proven'
}

const TONES: Record<MasteryState, string> = {
  unknown: 'bg-stone-200 text-stone-600',
  seen: 'bg-stone-200 text-stone-700',
  practiced: 'bg-amber-100 text-amber-800',
  proven: 'bg-emerald-100 text-emerald-800'
}

export function MasteryBadge({
  state,
  className = ''
}: {
  state: MasteryState
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${TONES[state]} ${className}`}
    >
      {LABELS[state]}
    </span>
  )
}

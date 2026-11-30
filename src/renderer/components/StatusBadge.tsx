export function StatusBadge({
  status,
  due
}: {
  status: string
  due?: boolean
}): React.JSX.Element {
  if (status === 'decayed') {
    return (
      <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-red-800">
        decayed
      </span>
    )
  }

  if (due) {
    return (
      <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-blue-800">
        due
      </span>
    )
  }

  if (status === 'known') {
    return (
      <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-800">
        known
      </span>
    )
  }

  if (status === 'learning') {
    return (
      <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-800">
        learning
      </span>
    )
  }

  return (
    <span className="inline-flex rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-600">
      unknown
    </span>
  )
}

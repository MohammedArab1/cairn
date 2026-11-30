import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  title,
  description,
  children
}: {
  eyebrow: string
  title: string
  description?: string
  children?: ReactNode
}): React.JSX.Element {
  return (
    <header className="mb-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{eyebrow}</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight text-ink">{title}</h1>
      {description ? (
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{description}</p>
      ) : null}
      {children ? <div className="mt-6">{children}</div> : null}
    </header>
  )
}

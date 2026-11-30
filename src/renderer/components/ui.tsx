import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white hover:brightness-95',
  secondary: 'border border-line bg-white text-ink hover:bg-sand/60',
  ghost: 'text-muted hover:bg-sand/60 hover:text-ink',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }): React.JSX.Element {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariants[variant]} ${className}`}
    />
  )
}

export function Section({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-2xl border border-line bg-white/60 p-6">
      <h2 className="font-serif text-xl text-ink">{title}</h2>
      {description ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{description}</p> : null}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  )
}

export function Field({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="text-[13px] font-medium text-ink">{label}</span>
      {hint ? <span className="mt-0.5 block text-xs leading-relaxed text-muted">{hint}</span> : null}
      <div className="mt-2">{children}</div>
    </label>
  )
}

export type UiStatus = {
  kind: 'idle' | 'busy' | 'ok' | 'error'
  message?: string
}

export function StatusText({ status }: { status: UiStatus }): React.JSX.Element | null {
  if (status.kind === 'idle' || !status.message) return null

  const tone =
    status.kind === 'ok'
      ? 'text-emerald-700'
      : status.kind === 'error'
        ? 'text-red-700'
        : 'text-muted'

  return <span className={`text-sm ${tone}`}>{status.message}</span>
}

export const inputClass =
  'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-stone-400 focus:border-accent/60 focus:ring-2 focus:ring-accent/15'

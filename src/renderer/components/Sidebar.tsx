import { useEffect, useState } from 'react'
import type { Route } from '../lib/ui'
import { useUi } from '../lib/ui'

const items: Array<{ route: Route; label: string; icon: React.JSX.Element }> = [
  {
    route: 'home',
    label: 'Home',
    icon: (
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3.5 9.2 10 3.6l6.5 5.6v6.2a.8.8 0 0 1-.8.8h-3.4v-4.1H7.7v4.1H4.3a.8.8 0 0 1-.8-.8V9.2Z" />
      </svg>
    )
  },
  {
    route: 'profile',
    label: 'Profile',
    icon: (
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="7" r="3" />
        <path d="M4.5 16c.7-2.8 2.8-4.3 5.5-4.3s4.8 1.5 5.5 4.3" strokeLinecap="round" />
      </svg>
    )
  },
  {
    route: 'ask',
    label: 'Ask',
    icon: (
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3.5 5.5A1.5 1.5 0 0 1 5 4h10a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 15 14H9l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5v-7Z" />
      </svg>
    )
  },
  {
    route: 'review',
    label: 'Review',
    icon: (
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M10 4.2a5.8 5.8 0 1 1-5.4 3.7" />
        <path d="M3.6 3.6v4.1h4.1" />
        <path d="M10 6.8v3.4l2.2 1.3" />
      </svg>
    )
  },
  {
    route: 'knowledge',
    label: 'Knowledge',
    icon: (
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="5" cy="10" r="2.1" />
        <circle cx="15" cy="5.2" r="2.1" />
        <circle cx="15" cy="14.8" r="2.1" />
        <path d="m7 9.1 5.9-2.9M7 10.9l5.9 2.9" />
      </svg>
    )
  },
  {
    route: 'progress',
    label: 'Progress',
    icon: (
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 16V9M8.7 16V5M13.3 16v-3M18 16V7" strokeLinecap="round" />
      </svg>
    )
  }
]

export function Sidebar(): React.JSX.Element {
  const route = useUi((state) => state.route)
  const setRoute = useUi((state) => state.setRoute)
  const dueCount = useUi((state) => state.dueCount)
  const setDueCount = useUi((state) => state.setDueCount)
  const [version, setVersion] = useState('')

  useEffect(() => {
    if (!window.api) return
    void window.api.app
      .info()
      .then((info) => setVersion(info.version))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!window.api) return
    void window.api.reviews
      .count()
      .then(setDueCount)
      .catch(() => undefined)
  }, [route, setDueCount])

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-sand/50">
      <div className="flex items-center gap-3 px-5 pt-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white">
          <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
            <rect x="5" y="22" width="22" height="6" rx="3" fill="currentColor" />
            <rect x="8.5" y="14" width="15" height="6" rx="3" fill="currentColor" opacity="0.8" />
            <rect x="12" y="7" width="8" height="5" rx="2.5" fill="currentColor" opacity="0.6" />
          </svg>
        </div>
        <div>
          <p className="font-serif text-xl leading-none text-ink">Cairn</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-muted">tutor with memory</p>
        </div>
      </div>

      <nav className="mt-8 space-y-1 px-3">
        {items.map((item) => (
          <button
            key={item.route}
            type="button"
            data-testid={`nav-${item.route}`}
            onClick={() => setRoute(item.route)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
              route === item.route
                ? 'bg-ink text-paper'
                : 'text-stone-600 hover:bg-white/70 hover:text-ink'
            }`}
          >
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {item.route === 'review' ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  route === item.route
                    ? 'bg-white/15 text-white'
                    : dueCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-stone-200 text-stone-500'
                }`}
              >
                {dueCount}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="mt-auto space-y-1 border-t border-line px-3 py-4">
        <button
          type="button"
          onClick={() => setRoute('settings')}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
            route === 'settings'
              ? 'bg-ink text-paper'
              : 'text-stone-600 hover:bg-white/70 hover:text-ink'
          }`}
        >
          <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
            <circle cx="7.2" cy="6" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="12.8" cy="10" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="8.8" cy="14" r="1.6" fill="currentColor" stroke="none" />
          </svg>
          <span>Settings</span>
        </button>
        <p className="px-3 pt-2 text-[11px] text-muted">{version ? `v${version}` : ' '}</p>
      </div>
    </aside>
  )
}

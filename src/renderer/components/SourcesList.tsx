import type { SearchSource } from '../../shared/learning'
import { searchSourceLabel } from '../../shared/search'

function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function dateLabel(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0] ?? value
}

export function SourcesList({
  sources,
  defaultOpen = false,
  showEmpty = false,
  title = 'Sources'
}: {
  sources: SearchSource[]
  defaultOpen?: boolean
  showEmpty?: boolean
  title?: string
}): React.JSX.Element | null {
  if (sources.length === 0) {
    return showEmpty ? (
      <p className="text-xs text-muted">No sources found. Cairn uses the model's knowledge.</p>
    ) : null
  }

  return (
    <details
      data-testid="sources-list"
      open={defaultOpen}
      className="rounded-xl border border-line bg-white/50 px-3 py-2 text-xs"
    >
      <summary className="cursor-pointer select-none font-medium text-stone-700">
        {title} ({sources.length})
      </summary>
      <ul className="mt-2 space-y-2">
        {sources.map((source, index) => {
          const url = safeUrl(source.url)
          return (
            <li
              key={`${source.id}-${index}`}
              data-testid="source-item"
              className="rounded-lg border border-line/70 bg-white/60 p-2"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="rounded-full bg-sand px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-stone-600">
                  {searchSourceLabel(source)}
                </span>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate font-medium text-accent underline"
                    title={source.title}
                  >
                    {source.title}
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate font-medium text-stone-700">
                    {source.title}
                  </span>
                )}
                {source.publishedAt ? (
                  <span className="text-[10px] text-muted">{dateLabel(source.publishedAt)}</span>
                ) : null}
              </div>
              {source.snippet ? (
                <p className="mt-1 line-clamp-3 leading-relaxed text-stone-600">{source.snippet}</p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </details>
  )
}

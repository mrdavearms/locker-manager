import { cn } from '@renderer/lib/cn'
import { skeletonWidths } from './skeletonWidths'

/** Stands in for content that is still loading. */
export function Skeleton({
  lines = 3,
  className
}: {
  lines?: number
  className?: string
}): React.JSX.Element {
  return (
    <div role="status" className={cn('grid gap-3', className)}>
      <span className="sr-only">Loading…</span>
      {skeletonWidths(lines).map((width, i) => (
        <span
          key={i}
          aria-hidden
          className="block h-4 rounded-(--radius-chip) bg-surface-muted motion-safe:animate-pulse"
          style={{ width }}
        />
      ))}
    </div>
  )
}

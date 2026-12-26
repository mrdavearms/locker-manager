import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@renderer/lib/cn'

/** Says what would be here and, if there is one, the next step. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
  testId
}: {
  icon?: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
  className?: string
  testId?: string
}): React.JSX.Element {
  return (
    <div
      data-testid={testId}
      className={cn('flex flex-col items-center px-6 py-10 text-center', className)}
    >
      {Icon && (
        <span className="mb-3 rounded-full bg-brand-soft p-3 text-brand">
          <Icon size={24} aria-hidden />
        </span>
      )}
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-ink-muted">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

import { cn } from '@renderer/lib/cn'

/** The line that says why a button is greyed. Point the button's aria-describedby at `id`. */
export function WhyNot({
  id,
  className,
  children
}: {
  id: string
  className?: string
  children: string | null | false | undefined
}): React.JSX.Element | null {
  if (!children) return null
  return (
    <p id={id} className={cn('text-xs text-ink-muted', className)} data-testid="why-not">
      {children}
    </p>
  )
}

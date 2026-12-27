import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useTerms } from '@renderer/lib/appContext'
import { cn } from '@renderer/lib/cn'
import { cueText, scrollCue, type ScrollCue } from '@renderer/lib/scrollCue'

const fade = 'pointer-events-none absolute inset-y-0 w-10 from-surface to-transparent'

/** Scrolls a bank sideways and, when it is wider than its box, says which way there is more. */
export function BankScroller({
  className,
  children
}: {
  className?: string
  children: ReactNode
}): React.JSX.Element {
  const terms = useTerms()
  const box = useRef<HTMLDivElement>(null)
  const [cue, setCue] = useState<ScrollCue>('none')
  const measure = useCallback(() => {
    if (box.current) setCue(scrollCue(box.current))
  }, [])
  // Before the first paint: the line above the bank would otherwise push the lockers
  // down just after they are shown, under a person's pointer.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    measure()
    // The box changes with the window, the bank inside it with its lockers.
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [measure])
  const left = cue === 'left' || cue === 'both'
  const right = cue === 'right' || cue === 'both'
  return (
    <>
      {cue !== 'none' && (
        <p
          data-testid="scroll-cue"
          className="flex items-center justify-end gap-1.5 px-4 pt-2 text-caption text-ink-muted"
        >
          {left && <ArrowLeft size={14} aria-hidden />}
          {cueText(cue, terms.locker.many)}
          {right && <ArrowRight size={14} aria-hidden />}
        </p>
      )}
      <div className="relative">
        {/* The scroll padding keeps a focused locker clear of the faded edges. */}
        <div ref={box} onScroll={measure} className={cn('scroll-px-12 overflow-x-auto', className)}>
          {children}
        </div>
        {left && <span aria-hidden className={cn(fade, 'left-0 bg-linear-to-r')} />}
        {right && <span aria-hidden className={cn(fade, 'right-0 bg-linear-to-l')} />}
      </div>
    </>
  )
}

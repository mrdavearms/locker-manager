import { useEffect, useState } from 'react'
import { DoorClosed, Search, UserRound } from 'lucide-react'
import type { QuickResult } from '@shared/history'
import { useTerms } from '@renderer/lib/appContext'
import { cn } from '@renderer/lib/cn'
import { Button } from './Button'
import { Modal } from './Modal'

const optionId = (r: QuickResult): string => `quick-find-${r.kind}-${r.id}`

/** Ctrl+K (Cmd+K on a Mac) from anywhere: a name, student ID, locker number, lock serial or key number (SPEC.md 4.11). */
export function QuickFind({
  open,
  title,
  onClose,
  onPick,
  onAddStudent
}: {
  open: boolean
  title: string
  onClose: () => void
  onPick: (r: QuickResult) => void
  /** Offered when nothing is found: add the typed name as a new student. */
  onAddStudent?: (typed: string) => void
}): React.JSX.Element {
  const terms = useTerms()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<QuickResult[]>([])
  const [active, setActive] = useState(0)
  // The text the current results answer; a search is in flight while it differs from what is typed.
  const [answered, setAnswered] = useState('')
  useEffect(() => {
    let cancelled = false
    if (q.trim() === '') return
    window.api.rpc('search.quick', { q }).then(
      (r) => {
        if (cancelled) return
        if (r.ok) {
          setResults(r.value)
          setActive(0)
        }
        setAnswered(q)
      },
      () => {
        if (!cancelled) setAnswered(q)
      }
    )
    return () => {
      cancelled = true
    }
  }, [q])
  const pending = q.trim() !== '' && answered !== q
  const shown = q.trim() === '' ? [] : results
  // Keep the chosen result in view as the arrow keys move down a long list.
  const activeId = shown[active] ? optionId(shown[active]) : null
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])
  const pick = (r: QuickResult | undefined): void => {
    if (!r) return
    setQ('')
    setAnswered('')
    setResults([])
    onPick(r)
  }
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={`Type a name, ${terms.studentId.one}, ${terms.locker.one.toLowerCase()} number, lock serial or key number.`}
      testId="quick-find"
    >
      <label className="relative block">
        <span className="sr-only">Search</span>
        <Search
          size={18}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
          aria-hidden
        />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, shown.length - 1))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            }
            if (e.key === 'Enter') pick(shown[active])
          }}
          className="h-12 w-full rounded-xl border border-line-strong bg-surface pl-11 pr-3 text-base"
          data-testid="quick-find-input"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls="quick-find-results"
          aria-activedescendant={shown[active] ? optionId(shown[active]) : undefined}
        />
      </label>
      {/* The options are the list items themselves: the focus stays in the box. */}
      <ul
        id="quick-find-results"
        role="listbox"
        aria-label="Results"
        // A long list scrolls, so it can be reached by keyboard.
        tabIndex={0}
        className="mt-3 max-h-80 overflow-auto"
      >
        {shown.map((r, i) => (
          <li
            key={optionId(r)}
            id={optionId(r)}
            role="option"
            aria-selected={i === active}
            onClick={() => pick(r)}
            onMouseEnter={() => setActive(i)}
            className={cn(
              'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left',
              i === active && 'bg-brand-soft'
            )}
          >
            {r.kind === 'student' ? (
              <UserRound size={18} className="text-brand" aria-hidden />
            ) : (
              <DoorClosed size={18} className="text-accent" aria-hidden />
            )}
            <span>
              <span className="block font-semibold">{r.title}</span>
              <span className="block text-sm text-ink-muted">{r.subtitle}</span>
            </span>
          </li>
        ))}
      </ul>
      <div role="status">
        {q.trim() !== '' && shown.length === 0 && pending && (
          <p className="px-3 py-2 text-sm text-ink-muted">Searching…</p>
        )}
        {q.trim() !== '' && shown.length === 0 && !pending && (
          <p className="px-3 py-2 text-sm text-ink-muted">Nothing found.</p>
        )}
      </div>
      {q.trim() !== '' && shown.length === 0 && !pending && onAddStudent && (
        <Button className="mx-3 mt-1" variant="secondary" onClick={() => onAddStudent(q.trim())}>
          Add {q.trim()} as a new student…
        </Button>
      )}
    </Modal>
  )
}

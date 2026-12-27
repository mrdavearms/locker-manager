import { useEffect, useLayoutEffect, useRef } from 'react'

// The panel beside a list (one locker, one student). In a narrow window it sits
// below the list, so choosing something has to bring it into view.

/**
 * Brings the panel (marked data-detail-panel) into view and puts the focus on its
 * heading. `opened` changes each time something is chosen; null when nothing is
 * ready to show.
 */
export function usePanelFocus(opened: string | null): void {
  useEffect(() => {
    if (opened === null) return
    // One turn later: a find box that is closing hands the focus back first.
    const timer = setTimeout(() => {
      // A dialog opened with the panel keeps the focus.
      if (document.querySelector('[role="dialog"]')) return
      const panel = document.querySelector<HTMLElement>('[data-detail-panel]')
      const heading = panel?.querySelector<HTMLElement>('h2')
      if (!panel || !heading) return
      const top = panel.getBoundingClientRect().top
      if (top < 0 || top > window.innerHeight / 2) panel.scrollIntoView({ block: 'start' })
      heading.focus({ preventScroll: true })
    })
    return () => clearTimeout(timer)
  }, [opened])
}

const NOT_TYPED_IN = new Set(['button', 'checkbox', 'radio', 'submit', 'reset', 'file'])

/**
 * Whether Escape, pressed with the focus on `target`, closes the panel. Not in a text
 * box, a notes box or a drop-down: what was typed there and not saved would go with it.
 */
export function escapeClosesPanel(
  target: { tagName?: string; type?: string; isContentEditable?: boolean } | null
): boolean {
  if (!target) return true
  if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    return false
  return target.tagName !== 'INPUT' || NOT_TYPED_IN.has(target.type ?? 'text')
}

/** Escape closes the panel, unless a dialog is open to take it. null when closed. */
export function useEscapeToClose(close: (() => void) | null): void {
  const latest = useRef(close)
  useLayoutEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || !latest.current) return
      if (document.querySelector('[role="dialog"]')) return
      if (!escapeClosesPanel(e.target as HTMLElement | null)) return
      latest.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

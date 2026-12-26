import { useEffect, useRef } from 'react'

/**
 * When the screen changes, puts the focus on the new screen's main heading, so a
 * keyboard or screen reader user starts there, and shows it from the top. `screen` is null until the first
 * screen is known; the first one is left alone. A dialog, or anything in the new
 * screen that takes the focus, wins.
 */
export function useHeadingFocus(screen: string | null): void {
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (screen === null || screen === last.current) return
    const first = last.current === null
    last.current = screen
    if (first) return
    const main = document.querySelector('main')
    if (!main) return
    const focus = (): boolean => {
      const heading = main.querySelector<HTMLElement>('h1')
      if (!heading) return false
      if (document.querySelector('[role="dialog"]')) return true
      // Something in the new screen already has the focus (a detail panel, or the
      // person has moved on): leave it there.
      if (document.activeElement !== main && main.contains(document.activeElement)) return true
      heading.tabIndex = -1
      // The page is one long scroll, so a new screen would open as far down as the last one.
      window.scrollTo(0, 0)
      heading.focus({ preventScroll: true })
      return true
    }
    // One turn later (a closing dialog hands the focus back first), and again
    // when a screen that is still loading draws its heading.
    const watch = new MutationObserver(() => {
      if (focus()) watch.disconnect()
    })
    const timer = setTimeout(() => {
      if (!focus()) watch.observe(main, { childList: true, subtree: true })
    })
    return () => {
      clearTimeout(timer)
      watch.disconnect()
    }
  }, [screen])
}

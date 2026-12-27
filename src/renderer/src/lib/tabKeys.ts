import type { KeyboardEvent } from 'react'
import { tabStep } from './roving'

/** The keydown handler of a tab list: the arrow keys choose and focus the next tab. */
export function tabKeys<T>(
  ids: readonly T[],
  orientation: 'horizontal' | 'vertical',
  choose: (id: T) => void
): (e: KeyboardEvent<HTMLElement>) => void {
  return (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
    const from = tabs.indexOf(e.target as HTMLElement)
    if (from < 0) return
    const next = tabStep(e.key, from, ids.length, orientation)
    if (next === null) return
    e.preventDefault()
    choose(ids[next]!)
    tabs[next]?.focus()
  }
}

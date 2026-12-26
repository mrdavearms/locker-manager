// Arrow keys for a set of controls that is one Tab stop (a "roving tabindex").

/** The item an arrow, Home or End key moves to in a list; null for other keys. */
export function listStep(key: string, index: number, count: number): number | null {
  if (key === 'ArrowUp') return Math.max(index - 1, 0)
  if (key === 'ArrowDown') return Math.min(index + 1, count - 1)
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

/** Where a tile sits in its bank, counted from 1; null when not stored. */
export interface Place {
  row: number | null
  column: number | null
}

/**
 * The tile an arrow, Home or End key moves to in a grid: the nearest one that way
 * in the same row or column, stepping over gaps. It stays put at an edge; null
 * for other keys.
 */
export function gridStep(
  key: string,
  places: readonly Place[],
  index: number,
  columns: number
): number | null {
  const at = places.map((p, i) => ({
    row: p.row ?? Math.floor(i / columns) + 1,
    column: p.column ?? (i % columns) + 1
  }))
  const from = at[index]!
  const inRow = key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End'
  if (!inRow && key !== 'ArrowUp' && key !== 'ArrowDown') return null
  const along = (p: { row: number; column: number }): number => (inRow ? p.column : p.row)
  const forward = key === 'ArrowRight' || key === 'ArrowDown' || key === 'End'
  let best = index
  at.forEach((p, i) => {
    if (inRow ? p.row !== from.row : p.column !== from.column) return
    if (forward ? along(p) <= along(from) : along(p) >= along(from)) return
    // Home and End want the farthest; an arrow wants the nearest.
    const farthest = key === 'Home' || key === 'End'
    const better =
      best === index ||
      (forward !== farthest ? along(p) < along(at[best]!) : along(p) > along(at[best]!))
    if (better) best = i
  })
  return best
}

/**
 * The tab an arrow, Home or End key moves to, wrapping at the ends; null for other
 * keys. A list that runs downwards uses up and down.
 */
export function tabStep(
  key: string,
  index: number,
  count: number,
  orientation: 'horizontal' | 'vertical'
): number | null {
  const [back, on] =
    orientation === 'vertical' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
  if (key === back) return (index - 1 + count) % count
  if (key === on) return (index + 1) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

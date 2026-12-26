// Fixed widths, not random ones: a placeholder that changes width on every redraw flickers.
const WIDTHS = ['100%', '86%', '93%', '72%']
const LAST = '55%'

/** One width per placeholder line. Blocks of two or more end on a short line. */
export function skeletonWidths(lines: number): string[] {
  const n = Math.max(0, Math.floor(lines))
  return Array.from({ length: n }, (_, i) =>
    n > 1 && i === n - 1 ? LAST : WIDTHS[i % WIDTHS.length]!
  )
}

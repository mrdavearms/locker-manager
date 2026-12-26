import { describe, expect, it } from 'vitest'
import { skeletonWidths } from '../../src/renderer/src/components/skeletonWidths'

describe('the widths of loading placeholder lines', () => {
  it('gives one width for each line', () => {
    expect(skeletonWidths(1)).toHaveLength(1)
    expect(skeletonWidths(9)).toHaveLength(9)
  })

  it('gives the same widths every time, so a redraw does not flicker', () => {
    expect(skeletonWidths(6)).toEqual(skeletonWidths(6))
  })

  it('ends a block of text on a short line', () => {
    expect(skeletonWidths(3).at(-1)).toBe('55%')
    expect(skeletonWidths(1)).toEqual(['100%'])
  })

  it('gives nothing for zero or less, and drops part lines', () => {
    expect(skeletonWidths(0)).toEqual([])
    expect(skeletonWidths(-2)).toEqual([])
    expect(skeletonWidths(2.7)).toHaveLength(2)
  })
})

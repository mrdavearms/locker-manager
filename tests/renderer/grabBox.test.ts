import { describe, expect, it } from 'vitest'
import { grabBox } from '../../src/renderer/src/lib/grabBox'

describe('grabBox', () => {
  it('leaves a part that is large enough exactly where it is', () => {
    expect(grabBox({ x: 2, y: 3, w: 40, h: 10 }, 7)).toEqual({
      drawnWidth: 280,
      drawnHeight: 70,
      left: 14,
      top: 21,
      width: 280,
      height: 70,
      thin: false
    })
  })

  it('gives a thin line a 24 pixel area with the line still drawn in the same place', () => {
    const b = grabBox({ x: 2, y: 20, w: 60, h: 0.3 }, 7)
    expect([b.width, b.height, b.thin]).toEqual([420, 24, true])
    expect(b.drawnHeight).toBe(4)
    expect(b.left).toBe(14)
    expect(b.top + (b.height - b.drawnHeight) / 2).toBe(140)
  })

  it('does the same for a narrow part', () => {
    const b = grabBox({ x: 10, y: 0, w: 1, h: 20 }, 7)
    expect([b.width, b.drawnWidth, b.thin]).toEqual([24, 7, true])
    expect(b.left + (b.width - b.drawnWidth) / 2).toBe(70)
  })
})

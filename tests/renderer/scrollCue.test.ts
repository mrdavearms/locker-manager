import { describe, expect, it } from 'vitest'
import { cueText, scrollCue } from '../../src/renderer/src/lib/scrollCue'

const box = (
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number
): { scrollLeft: number; clientWidth: number; scrollWidth: number } => ({
  scrollLeft,
  clientWidth,
  scrollWidth
})

describe('the cue on a bank wider than the window', () => {
  it('shows nothing when the whole bank fits', () => {
    expect(scrollCue(box(0, 900, 900))).toBe('none')
    expect(scrollCue(box(0, 900, 400))).toBe('none')
  })
  it('points to the side, or sides, that hold more', () => {
    expect(scrollCue(box(0, 900, 3000))).toBe('right')
    expect(scrollCue(box(500, 900, 3000))).toBe('both')
    expect(scrollCue(box(2100, 900, 3000))).toBe('left')
  })
  it('ignores part pixels, which a zoomed window leaves at each end', () => {
    expect(scrollCue(box(0, 900, 901))).toBe('none')
    expect(scrollCue(box(0.6, 900, 3000))).toBe('right')
    expect(scrollCue(box(2099.4, 900, 3000))).toBe('left')
  })
  it('says it in the school’s own word', () => {
    expect(cueText('right', 'Lockers')).toBe('More lockers to the right')
    expect(cueText('left', 'Cubbies')).toBe('More cubbies to the left')
    expect(cueText('both', 'Lockers')).toBe('More lockers to the left and right')
  })
})

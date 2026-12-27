import { describe, expect, it } from 'vitest'
import { tabStep } from '../../src/renderer/src/lib/roving'

describe('arrow keys on a list of tabs', () => {
  it('moves along the tabs and wraps at the ends', () => {
    expect(tabStep('ArrowRight', 0, 3, 'horizontal')).toBe(1)
    expect(tabStep('ArrowRight', 2, 3, 'horizontal')).toBe(0)
    expect(tabStep('ArrowLeft', 0, 3, 'horizontal')).toBe(2)
    expect(tabStep('Home', 2, 3, 'horizontal')).toBe(0)
    expect(tabStep('End', 0, 3, 'horizontal')).toBe(2)
  })
  it('uses up and down for a list that runs downwards', () => {
    expect(tabStep('ArrowDown', 0, 3, 'vertical')).toBe(1)
    expect(tabStep('ArrowUp', 0, 3, 'vertical')).toBe(2)
    expect(tabStep('ArrowRight', 0, 3, 'vertical')).toBeNull()
    expect(tabStep('ArrowDown', 0, 3, 'horizontal')).toBeNull()
  })
  it('leaves other keys alone', () => {
    expect(tabStep('Enter', 0, 3, 'horizontal')).toBeNull()
  })
})

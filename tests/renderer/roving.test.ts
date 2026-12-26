import { describe, expect, it } from 'vitest'
import { gridStep, listStep } from '../../src/renderer/src/lib/roving'

describe('arrow keys in a list with one Tab stop', () => {
  it('moves one at a time and stops at each end', () => {
    expect(listStep('ArrowDown', 0, 3)).toBe(1)
    expect(listStep('ArrowUp', 2, 3)).toBe(1)
    expect(listStep('ArrowUp', 0, 3)).toBe(0)
    expect(listStep('ArrowDown', 2, 3)).toBe(2)
  })
  it('jumps to the ends, and leaves other keys alone', () => {
    expect(listStep('Home', 2, 3)).toBe(0)
    expect(listStep('End', 0, 3)).toBe(2)
    expect(listStep('Enter', 1, 3)).toBeNull()
    expect(listStep('Tab', 1, 3)).toBeNull()
  })
})

describe('arrow keys in a bank of lockers', () => {
  // Numbered down each column, with no locker at the bottom of column 2:
  //   0 2 4
  //   1 . 5
  const at = (row: number, column: number): { row: number; column: number } => ({ row, column })
  const bank = [at(1, 1), at(2, 1), at(1, 2), at(1, 3), at(2, 3)]
  it('moves to the neighbour on screen, not the next number', () => {
    expect(gridStep('ArrowRight', bank, 0, 3)).toBe(2)
    expect(gridStep('ArrowDown', bank, 0, 3)).toBe(1)
    expect(gridStep('ArrowUp', bank, 1, 3)).toBe(0)
    expect(gridStep('ArrowLeft', bank, 2, 3)).toBe(0)
  })
  it('steps over a gap and holds at the edges', () => {
    expect(gridStep('ArrowRight', bank, 1, 3)).toBe(4)
    expect(gridStep('ArrowDown', bank, 2, 3)).toBe(2)
    expect(gridStep('ArrowLeft', bank, 0, 3)).toBe(0)
    expect(gridStep('ArrowUp', bank, 0, 3)).toBe(0)
  })
  it('goes to the ends of the row with Home and End', () => {
    expect(gridStep('Home', bank, 4, 3)).toBe(1)
    expect(gridStep('End', bank, 0, 3)).toBe(3)
    expect(gridStep('Enter', bank, 0, 3)).toBeNull()
  })
  it('lays out lockers with no stored place left to right', () => {
    const loose = Array.from({ length: 5 }, () => ({ row: null, column: null }))
    expect(gridStep('ArrowRight', loose, 0, 3)).toBe(1)
    expect(gridStep('ArrowDown', loose, 0, 3)).toBe(3)
  })
})

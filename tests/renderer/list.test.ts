import { describe, expect, it } from 'vitest'
import { listText, parseList } from '../../src/renderer/src/lib/list'

describe('comma-separated fields', () => {
  it('splits on commas and drops blanks', () => {
    expect(parseList('7, 8')).toEqual(['7', '8'])
    expect(parseList(' 07A,,07B, ')).toEqual(['07A', '07B'])
    expect(parseList('')).toEqual([])
  })
  it('keeps what is being typed while it means the same list', () => {
    expect(listText('7,', ['7'])).toBe('7,')
    expect(listText('7, ', ['7'])).toBe('7, ')
  })
  it('shows the stored list when it has changed elsewhere', () => {
    expect(listText('7,', ['9', '10'])).toBe('9, 10')
  })
})

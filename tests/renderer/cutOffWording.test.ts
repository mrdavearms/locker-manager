import { describe, expect, it } from 'vitest'
import { cutOffWording } from '../../src/renderer/src/lib/cutOffWording'

describe('the warning that a list was too long', () => {
  it('names the limit, never how many of the rows had something in them', () => {
    // A 2-row list whose far rows could not be checked must not read "the first 2 rows".
    const w = cutOffWording(['SYNTHETIC list.xls'], 'Year level')
    expect(w.files).toEqual(['Only the first 20,000 rows of SYNTHETIC list.xls were read.'])
    expect(w.title).toBe('Some students may be missing from this import')
    expect(w.why).toMatch(/^Possible leavers are not listed for this import/)
  })
  it('offers a way out whether or not the list really is that long', () => {
    const w = cutOffWording(['a.xls', 'b.csv'], 'Grade')
    expect(w.files).toHaveLength(2)
    expect(w.next).toContain('one for each grade')
    expect(w.next).toContain('save it as CSV')
  })
})

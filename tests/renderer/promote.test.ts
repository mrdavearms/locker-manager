import { describe, expect, it } from 'vitest'
import { promoteCounts, promoteText } from '../../src/renderer/src/lib/promote'

const years = (...y: (string | null)[]): { yearLevel: string | null }[] =>
  y.map((yearLevel) => ({ yearLevel }))

describe('what "Move everyone up" will do', () => {
  it('counts the students who move up, leave and stay, as the file will treat them', () => {
    expect(promoteCounts(years('7', '11', '12', '13', null, 'Foundation'), '12')).toEqual({
      up: 2,
      left: 2,
      same: 2
    })
  })
  it('says the counts in plain words', () => {
    expect(promoteText({ up: 1, left: 2, same: 0 }, 'Year level', '12')).toEqual([
      '1 student moves up one year level.',
      '2 students in year level 12 or above are marked as left.'
    ])
    expect(promoteText({ up: 3, left: 1, same: 2 }, 'Year level', '12')).toEqual([
      '3 students move up one year level.',
      '1 student in year level 12 or above is marked as left.',
      '2 students with no year level number stay as they are.'
    ])
  })
})

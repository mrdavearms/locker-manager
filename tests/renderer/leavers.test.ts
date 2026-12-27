import { describe, expect, it } from 'vitest'
import { DEFAULT_TERMS } from '../../src/shared/terminology'
import {
  leaversWithoutLocker,
  leavingCounts,
  leavingText,
  possibleLeavers
} from '../../src/renderer/src/lib/leavers'

const student = (
  id: string,
  locker: string | null,
  more: { active?: boolean; notInImportSince?: string | null; excludedReason?: string | null } = {}
) => ({
  id,
  locker: locker ? { id: locker, number: locker } : null,
  active: true,
  notInImportSince: '2026-10-05',
  excludedReason: null,
  ...more
})

describe('possible leavers on screen', () => {
  it('takes only possible leavers, even while the list still shows everyone enrolled', () => {
    const list = [
      student('a', null),
      student('b', '1', { notInImportSince: null }),
      student('c', '2', { active: false })
    ]
    expect(possibleLeavers(list).map((s) => s.id)).toEqual(['a'])
  })

  it('counts those allocation would otherwise place: no locker, and not excluded', () => {
    expect(
      leaversWithoutLocker([
        student('a', null),
        student('b', '1'),
        student('c', null, { excludedReason: 'SYNTHETIC reason' }),
        student('d', null, { notInImportSince: null })
      ])
    ).toBe(1)
  })

  it('says how many students and lockers, a shared locker once', () => {
    const c = leavingCounts([student('a', '1'), student('b', '1'), student('c', null)])
    expect(c).toEqual({ students: 3, lockers: 1 })
    expect(leavingText(c, DEFAULT_TERMS)[0]).toMatch(/^They hold 1 locker\./)
    expect(leavingText({ students: 3, lockers: 5 }, DEFAULT_TERMS)[0]).toMatch(
      /^They hold 5 lockers\./
    )
    expect(leavingText({ students: 3, lockers: 0 }, DEFAULT_TERMS)[0]).toBe(
      'None of them holds a locker.'
    )
    expect(leavingText({ students: 1, lockers: 0 }, DEFAULT_TERMS)[0]).toBe('They hold no locker.')
  })

  it('uses the school’s own words', () => {
    const terms = { ...DEFAULT_TERMS, locker: { one: 'Cubby', many: 'Cubbies' } }
    expect(leavingText({ students: 3, lockers: 5 }, terms).join(' ')).toContain('5 cubbies')
    expect(leavingText({ students: 3, lockers: 5 }, terms).join(' ')).not.toMatch(/lockers?\b/)
  })
})

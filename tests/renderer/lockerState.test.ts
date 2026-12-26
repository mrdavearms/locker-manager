import { describe, expect, it } from 'vitest'
import {
  LOCKER_STATES,
  lockerCounts,
  lockerState,
  type LockerState
} from '../../src/renderer/src/lib/lockerState'

const ava = { studentId: 'a', name: 'Ava Synthetic', group: null }
const locker = (
  status: 'in_service' | 'out_of_service' | 'reserved',
  held = false
): Parameters<typeof lockerState>[0] => ({ status, holders: held ? [ava] : [] })

describe('the state a locker tile shows', () => {
  it('is in use or spare while the locker is in service', () => {
    expect(lockerState(locker('in_service', true))).toBe('held')
    expect(lockerState(locker('in_service'))).toBe('spare')
  })

  it('is still reserved or out when a student holds the locker', () => {
    expect(lockerState(locker('reserved', true))).toBe('reserved')
    expect(lockerState(locker('out_of_service', true))).toBe('out')
    expect(lockerState(locker('reserved'))).toBe('reserved')
    expect(lockerState(locker('out_of_service'))).toBe('out')
  })

  it('has its own word, fill and stripe, so colour is never the only signal', () => {
    const all = Object.values(LOCKER_STATES)
    for (const part of ['word', 'key', 'fill', 'stripe'] as const)
      expect(new Set(all.map((s) => s[part])).size).toBe(all.length)
    for (const s of all) expect(s.key.startsWith(s.word)).toBe(true)
    for (const id of Object.keys(LOCKER_STATES) as LockerState[]) {
      expect(LOCKER_STATES[id].fill).toBe(`bg-locker-${id}`)
      expect(LOCKER_STATES[id].stripe).toBe(`bg-locker-${id}-edge`)
    }
  })
})

describe('the counts above the lockers', () => {
  it('does not take a reserved locker with a holder off the spares twice', () => {
    expect(
      lockerCounts([
        locker('in_service', true),
        locker('in_service'),
        locker('in_service'),
        locker('reserved', true),
        locker('out_of_service')
      ])
    ).toEqual({ total: 5, inUse: 2, spare: 2, notInService: 2 })
  })
  it('is all zero with no lockers', () => {
    expect(lockerCounts([])).toEqual({ total: 0, inUse: 0, spare: 0, notInService: 0 })
  })
})

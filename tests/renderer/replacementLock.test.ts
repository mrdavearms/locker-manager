import { describe, expect, it } from 'vitest'
import { DEFAULT_LOCK } from '../../src/shared/locks'
import { replacementLock } from '../../src/renderer/src/lib/replacementLock'

// What "Replace this lock" starts with: another lock like the one that is there now.

const usual = { type: 'combination_builtin', dials: 4, positionsPerDial: 10 } as const

describe('replacementLock', () => {
  it('starts with the dials of the lock on the locker, not the usual lock', () => {
    expect(
      replacementLock(
        { lockType: 'combination_padlock_settable', lockDials: 3, lockPositionsPerDial: 40 },
        usual
      )
    ).toEqual({ type: 'combination_padlock_settable', dials: 3, positionsPerDial: 40 })
  })

  it('uses the usual dials when the lock there now has none', () => {
    expect(
      replacementLock(
        { lockType: 'keyed_padlock', lockDials: null, lockPositionsPerDial: null },
        usual
      )
    ).toEqual({ type: 'keyed_padlock', dials: 4, positionsPerDial: 10 })
  })

  it('has something to start with before the usual lock has been read', () => {
    expect(
      replacementLock({ lockType: 'electronic', lockDials: null, lockPositionsPerDial: null }, null)
    ).toEqual({ ...DEFAULT_LOCK, type: 'electronic' })
  })
})

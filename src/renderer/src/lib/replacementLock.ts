import type { LockerView } from '@shared/locations'
import { DEFAULT_LOCK, type LockDefaults, type LockType } from '@shared/locks'

/** The lock on a locker now, as the lockers list gives it. */
export type CurrentLock = Pick<LockerView, 'lockDials' | 'lockPositionsPerDial'> & {
  lockType: LockType
}

/**
 * What "Replace this lock" starts with: another lock like the one there now. A lock with
 * no dials (one with keys) says nothing about them, so the school's usual ones are used.
 */
export function replacementLock(now: CurrentLock, usual: LockDefaults | null): LockDefaults {
  const shape = usual ?? DEFAULT_LOCK
  return {
    type: now.lockType,
    dials: now.lockDials ?? shape.dials,
    positionsPerDial: now.lockPositionsPerDial ?? shape.positionsPerDial
  }
}

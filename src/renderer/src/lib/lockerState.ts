import type { LockerView } from '@shared/locations'

// What a locker tile shows, on the Lockers screen, in the draft and in the key.

export type LockerState = 'held' | 'spare' | 'reserved' | 'out'

type Tile = Pick<LockerView, 'status' | 'holders'>

/** Reserved and out of service come first: a student may still hold such a locker. */
export function lockerState(l: Tile): LockerState {
  if (l.status === 'out_of_service') return 'out'
  if (l.status === 'reserved') return 'reserved'
  return l.holders.length > 0 ? 'held' : 'spare'
}

/** The word on a tile, the longer one in the key, and the classes for the colours. */
export const LOCKER_STATES: Record<
  LockerState,
  { word: string; key: string; fill: string; stripe: string }
> = {
  held: {
    word: 'In use',
    key: 'In use',
    fill: 'bg-locker-held',
    stripe: 'bg-locker-held-edge'
  },
  spare: {
    word: 'Spare',
    key: 'Spare',
    fill: 'bg-locker-spare',
    stripe: 'bg-locker-spare-edge'
  },
  reserved: {
    word: 'Reserved',
    key: 'Reserved',
    fill: 'bg-locker-reserved',
    stripe: 'bg-locker-reserved-edge'
  },
  out: {
    word: 'Out',
    key: 'Out of service',
    fill: 'bg-locker-out',
    stripe: 'bg-locker-out-edge'
  }
}

/** A held locker that is reserved or out counts as in use and as not in service. */
export function lockerCounts(lockers: readonly Tile[]): {
  total: number
  inUse: number
  spare: number
  notInService: number
} {
  return {
    total: lockers.length,
    inUse: lockers.filter((l) => l.holders.length > 0).length,
    spare: lockers.filter((l) => lockerState(l) === 'spare').length,
    notInService: lockers.filter((l) => l.status !== 'in_service').length
  }
}

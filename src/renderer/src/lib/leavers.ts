import type { StudentView } from '@shared/students'
import type { Terminology } from '@shared/terminology'
import { plural } from './format'

// Possible leavers: enrolled in the file, but missing from the latest import.

type Leaver = Pick<StudentView, 'active' | 'notInImportSince' | 'locker' | 'excludedReason'>

/** A list still loading after a change of tab shows other students too, so pick them out. */
export function possibleLeavers<T extends Pick<Leaver, 'active' | 'notInImportSince'>>(
  students: readonly T[]
): T[] {
  return students.filter((s) => s.active && s.notInImportSince !== null)
}

/** The ones an allocation would place if they were included. The same rule as the main process. */
export function leaversWithoutLocker(students: readonly Leaver[]): number {
  return possibleLeavers(students).filter((s) => !s.locker && !s.excludedReason).length
}

export interface LeavingCounts {
  students: number
  /** A shared locker counts once. */
  lockers: number
}

export function leavingCounts(students: readonly Pick<Leaver, 'locker'>[]): LeavingCounts {
  return {
    students: students.length,
    lockers: new Set(students.flatMap((s) => (s.locker ? [s.locker.id] : []))).size
  }
}

export function lockerCount(n: number, terms: Pick<Terminology, 'locker'>): string {
  return plural(n, terms.locker.one.toLowerCase(), terms.locker.many.toLowerCase())
}

/** What marking them as left will do, one line each. */
export function leavingText(c: LeavingCounts, terms: Pick<Terminology, 'locker'>): string[] {
  return [
    c.lockers > 0
      ? `They hold ${lockerCount(c.lockers, terms)}. ${c.lockers === 1 ? 'It is' : 'All are'} freed, and any lock that needs a new code goes on the reset list.`
      : c.students === 1
        ? `They hold no ${terms.locker.one.toLowerCase()}.`
        : `None of them holds a ${terms.locker.one.toLowerCase()}.`,
    'Their records stay in the file, under Left.',
    'Undo puts it all back straight away.'
  ]
}

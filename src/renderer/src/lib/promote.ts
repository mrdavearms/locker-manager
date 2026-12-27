import { plural } from './format'

export interface PromoteCounts {
  up: number
  left: number
  /** Students with no year level number, who are not changed. */
  same: number
}

/** The same rule as the main process uses when it moves students up. */
export function promoteCounts(
  students: readonly { yearLevel: string | null }[],
  lastYearLevel: string
): PromoteCounts {
  const counts = { up: 0, left: 0, same: 0 }
  for (const { yearLevel } of students) {
    if (yearLevel === null || !/^\d+$/.test(yearLevel)) counts.same++
    else if (Number(yearLevel) >= Number(lastYearLevel)) counts.left++
    else counts.up++
  }
  return counts
}

export function promoteText(c: PromoteCounts, yearTerm: string, lastYearLevel: string): string[] {
  const year = yearTerm.toLowerCase()
  return [
    `${plural(c.up, 'student')} ${c.up === 1 ? 'moves' : 'move'} up one ${year}.`,
    `${plural(c.left, 'student')} in ${year} ${lastYearLevel} or above ${c.left === 1 ? 'is' : 'are'} marked as left.`,
    ...(c.same > 0
      ? [
          `${plural(c.same, 'student')} with no ${year} number ${c.same === 1 ? 'stays as they are' : 'stay as they are'}.`
        ]
      : [])
  ]
}

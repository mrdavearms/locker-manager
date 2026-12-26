import { IMPORT_MAX_ROWS } from '@shared/importTypes'

export interface CutOffWording {
  title: string
  /** One line for each file. */
  files: string[]
  why: string
  next: string
}

/**
 * The warning for files with more rows than an import reads. It must also be true when
 * the rest of a file could not be checked, so it gives the limit, not a count of rows
 * with something in them, and offers CSV for a file that only looks long.
 */
export function cutOffWording(fileNames: readonly string[], yearLevel: string): CutOffWording {
  const limit = IMPORT_MAX_ROWS.toLocaleString('en-AU')
  return {
    title: 'Some students may be missing from this import',
    files: fileNames.map((f) => `Only the first ${limit} rows of ${f} were read.`),
    why: 'Possible leavers are not listed for this import, because a student who seems to be missing may be further down the file.',
    next: `If the list is longer than that, split it into smaller files, for example one for each ${yearLevel.toLowerCase()}, and import them together. If it is not, open the file in Excel, save it as CSV and import the CSV file.`
  }
}

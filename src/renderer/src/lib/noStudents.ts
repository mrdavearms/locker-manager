import type { StudentFilter } from '@shared/students'
import type { Terminology } from '@shared/terminology'

/** What an empty Students list says. `first` means the school has no students at all yet. */
export function noStudents({
  filter,
  searching,
  enrolled,
  terms
}: {
  filter: StudentFilter
  searching: boolean
  enrolled: number | undefined
  terms: Pick<Terminology, 'locker' | 'studentId'>
}): { title: string; body: string; first: boolean } {
  const locker = terms.locker.one.toLowerCase()
  if (filter === 'current' && enrolled === 0)
    return {
      title: 'No students yet',
      body: 'Import an export from your student system, such as Compass, or add students one at a time.',
      first: true
    }
  if (searching)
    return {
      title: 'Nobody on this list matches your search',
      body: `Try part of a name, a ${terms.studentId.one} or a ${locker} number.`,
      first: false
    }
  const lists: Partial<Record<StudentFilter, [string, string]>> = {
    no_locker: [`Nobody is without a ${locker}`, `Students who need a ${locker} are listed here.`],
    possible_leavers: [
      'No possible leavers',
      'Students missing from your latest import are listed here for you to check.'
    ],
    name_check: [
      'No names to check',
      'Names whose spelling or capitals may be wrong are listed here.'
    ],
    left: ['Nobody has left', 'Students marked as left are kept here.']
  }
  const [title, body] = lists[filter] ?? ['Nobody here', 'Students are listed here.']
  return { title, body, first: false }
}

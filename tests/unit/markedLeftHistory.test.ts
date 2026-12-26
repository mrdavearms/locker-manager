import { describe, expect, it, vi } from 'vitest'
import { appendAudit } from '../../src/main/db/context'
import type { LockerDb } from '../../src/main/db/db'
import { listHistory } from '../../src/main/repos/history'
import { listStudents } from '../../src/main/repos/students'
import { buildReport } from '../../src/main/reports/build'
import { lockerHandlers } from '../../src/main/rpc/lockerHandlers'
import { allocatedDemo } from './fixtures'
import { testContext } from './helpers'

// "Mark all as left" is one history entry for many students. The history still has to
// say who they were, and find them by name. All SYNTHETIC.

vi.mock('electron', () => ({ ipcMain: { handle: () => undefined } }))
vi.mock('electron-log/main', () => ({
  default: { info: () => undefined, warn: () => undefined, error: () => undefined }
}))

const h = lockerHandlers['students.markLeft']
if (h.kind !== 'write') throw new Error('students.markLeft must be a write')
const write = h

/** Renames `n` students who hold a locker and marks them as possible leavers. */
function possibleLeavers(db: LockerDb, n: number): { id: string; lockerId: string }[] {
  const names = ['Ada', 'Bo', 'Cy', 'Di', 'Ed']
  return listStudents(db, { filter: 'current' })
    .filter((s) => s.locker)
    .slice(0, n)
    .map((s, i) => {
      db.run(
        `UPDATE student SET first_name = $f, last_name = 'Synthetic', preferred_name = NULL,
                not_in_import_since = '2026-10-05' WHERE id = $id`,
        { $id: s.id, $f: names[i]! }
      )
      return { id: s.id, lockerId: s.locker!.id }
    })
}

function markAll(db: LockerDb, students: { id: string; lockerId: string | null }[]): void {
  const ctx = testContext()
  const result = write.run(db, ctx, { students })
  appendAudit(db, ctx, write.audit({ students }, result))
}

const marked = (db: LockerDb, search?: string) =>
  listHistory(db, { limit: 50, ...(search ? { search } : {}) }).filter(
    (e) => e.action === 'students.marked_left'
  )

describe('the history of students marked as left together', () => {
  it('finds each of them by name, and says who they were', async () => {
    const { db } = await allocatedDemo()
    markAll(db, possibleLeavers(db, 3))
    for (const who of ['Ada Synthetic', 'bo synth', 'Cy'])
      expect(marked(db, who), who).toHaveLength(1)
    expect(marked(db)[0]!.detail).toBe('Ada Synthetic, Bo Synthetic, Cy Synthetic')
    expect(marked(db, 'Nobody Synthetic')).toEqual([])
  })

  it('finds a student by the name they go by', async () => {
    const { db } = await allocatedDemo()
    const listed = possibleLeavers(db, 2)
    db.run("UPDATE student SET preferred_name = 'Bobby' WHERE id = $id", { $id: listed[1]!.id })
    markAll(db, listed)
    expect(marked(db, 'Bobby Synthetic')).toHaveLength(1)
    expect(marked(db, 'Bo Synthetic')).toHaveLength(1)
  })

  it('puts the student searched for first when there are too many to name', async () => {
    const { db } = await allocatedDemo()
    markAll(db, possibleLeavers(db, 5))
    expect(marked(db)[0]!.detail).toBe('Ada Synthetic, Bo Synthetic, Cy Synthetic and 2 more')
    expect(marked(db, 'Ed Synthetic')[0]!.detail).toBe(
      'Ed Synthetic, Ada Synthetic, Bo Synthetic and 2 more'
    )
  })

  it('does not name a student who was listed but left as they were', async () => {
    const { db } = await allocatedDemo()
    const listed = possibleLeavers(db, 3)
    // Found to be still enrolled after the list was shown.
    db.run('UPDATE student SET not_in_import_since = NULL WHERE id = $id', { $id: listed[2]!.id })
    markAll(db, listed)
    expect(marked(db, 'Cy Synthetic')).toEqual([])
    expect(marked(db)[0]!.detail).toBe('Ada Synthetic, Bo Synthetic')
  })

  it('names them in the Changes report too', async () => {
    const { db } = await allocatedDemo()
    markAll(db, possibleLeavers(db, 2))
    const details = buildReport(db, {
      id: 'changes',
      group: null,
      since: '2020-01-01',
      includeCodes: false
    }).sections.flatMap((s) => s.rows.map((r) => r.detail))
    expect(details).toContain('Ada Synthetic, Bo Synthetic')
  })

  it('still lists an entry written before the names were kept', async () => {
    const { db } = await allocatedDemo()
    appendAudit(db, testContext(), {
      action: 'students.marked_left',
      entity: 'student',
      after: { left: 3, lockers: 3, notMarked: 0 }
    })
    expect(marked(db)[0]!.detail).toBeNull()
    expect(marked(db, 'Ada')).toEqual([])
  })
})

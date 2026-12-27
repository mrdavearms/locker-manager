import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { rpcParams } from '../../src/shared/rpc'
import type { LockerDb } from '../../src/main/db/db'
import { LockerDb as Db } from '../../src/main/db/db'
import { createDemoDatabase } from '../../src/main/demo/demoSchool'
import { nodeFs } from '../../src/main/file/fsPort'
import { DataFileSession } from '../../src/main/file/session'
import {
  assignStudent,
  currentAssignment,
  draftAllocation,
  markStudentsLeft,
  moveStudent,
  releaseStudent,
  savedPlan,
  suggestLocker
} from '../../src/main/repos/assignments'
import { listStudents, markStillHere, studentCounts } from '../../src/main/repos/students'
import { registerRpc, replayChange, type Handlers } from '../../src/main/rpc/registry'
import { lockerHandlers } from '../../src/main/rpc/lockerHandlers'
import { allocatedDemo } from './fixtures'
import { testContext } from './helpers'
import { tempDir } from './file/tmp'

// Leavers at the start of the year (SPEC.md 4.4): students missing from the last import
// are left out of allocation, and can all be marked as left at once. All SYNTHETIC.

vi.mock('electron', () => ({ ipcMain: { handle: () => undefined } }))
vi.mock('electron-log/main', () => ({
  default: { info: () => undefined, warn: () => undefined, error: () => undefined }
}))

function flag(db: LockerDb, ids: readonly string[]): void {
  for (const id of ids)
    db.run("UPDATE student SET not_in_import_since = '2026-10-05' WHERE id = $id", { $id: id })
}

const holders = (db: LockerDb, n: number): { id: string; lockerId: string }[] =>
  listStudents(db, { filter: 'current' })
    .filter((s) => s.locker)
    .slice(0, n)
    .map((s) => ({ id: s.id, lockerId: s.locker!.id }))

const active = (db: LockerDb, id: string): boolean =>
  db.get<{ active: number }>('SELECT active FROM student WHERE id = $id', { $id: id })!.active === 1

describe('possible leavers and allocation', () => {
  async function flaggedDemo() {
    const db = await createDemoDatabase(testContext(), '0.6.0')
    const before = draftAllocation(db, savedPlan(db)).draft
    const ids = before.assignments.slice(0, 3).map((a) => a.studentId)
    flag(db, ids)
    return { db, ids, before }
  }

  it('are left out by default, and the draft says who', async () => {
    const { db, ids, before } = await flaggedDemo()
    const { draft } = draftAllocation(db, savedPlan(db))
    expect(draft.assignments).toHaveLength(before.assignments.length - 3)
    expect(draft.assignments.filter((a) => ids.includes(a.studentId))).toEqual([])
    expect(draft.unplaced).toEqual([])
    expect(
      draft.skipped.filter((s) => s.reason === 'possible_leaver').map((s) => s.studentId)
    ).toEqual(expect.arrayContaining(ids))
    expect(draft.skipped.filter((s) => s.reason === 'possible_leaver')).toHaveLength(3)
  })

  it('are placed as before when asked for', async () => {
    const { db, before } = await flaggedDemo()
    const { draft } = draftAllocation(db, savedPlan(db), { includePossibleLeavers: true })
    expect(draft).toEqual(before)
  })

  it('who already hold a locker or never get one are not counted as left out', async () => {
    const { db } = await allocatedDemo()
    const holder = holders(db, 1)[0]!
    const never = db.get<{ id: string }>("SELECT id FROM student WHERE group_code = 'ZZZ' LIMIT 1")!
    flag(db, [holder.id, never.id])
    const { skipped } = draftAllocation(db, savedPlan(db)).draft
    const why = (id: string) => skipped.filter((s) => s.studentId === id).map((s) => s.reason)
    expect(why(holder.id)).toEqual(['has_locker'])
    expect(why(never.id)).toEqual(['excluded'])
  })

  it('can still be given a locker by hand', async () => {
    const { db, ids } = await flaggedDemo()
    expect(suggestLocker(db, ids[0]!)).not.toBeNull()
  })

  it('the switch goes with the request, is off unless asked for, and is not in the plan', async () => {
    const { db, ids } = await flaggedDemo()
    const h = lockerHandlers['allocation.draft']
    if (h.kind !== 'read') throw new Error('allocation.draft must be a read')
    const plan = savedPlan(db)
    const placed = (raw: unknown): boolean =>
      h
        .run(db, rpcParams['allocation.draft'].parse(raw))
        .draft.assignments.some((a) => a.studentId === ids[0])
    expect(placed({ plan })).toBe(false)
    expect(placed({ plan, includePossibleLeavers: true })).toBe(true)
    expect(savedPlan(db)).not.toHaveProperty('includePossibleLeavers')
  })
})

describe('Mark all as left', () => {
  it('marks each student and frees their lockers', async () => {
    const { db, ctx } = await allocatedDemo()
    const listed = holders(db, 3)
    const spare = db.get<{ id: string }>("SELECT id FROM student WHERE group_code = 'ZZZ' LIMIT 1")!
    flag(db, [...listed.map((s) => s.id), spare.id])
    const before = studentCounts(db)
    expect(before.possibleLeavers).toBe(4)
    expect(markStudentsLeft(db, ctx, [...listed, { id: spare.id, lockerId: null }])).toEqual({
      left: 4,
      lockers: 3,
      notMarked: 0
    })
    expect(studentCounts(db)).toMatchObject({
      possibleLeavers: 0,
      left: before.left + 4,
      current: before.current - 4
    })
    for (const s of listed) expect(currentAssignment(db, s.id)).toBeNull()
  })

  it('leaves the file exactly as marking them one at a time does', async () => {
    const { db, ctx } = await allocatedDemo()
    const listed = holders(db, 4)
    flag(
      db,
      listed.map((s) => s.id)
    )
    const single = await Db.fromBytes(db.export())
    for (const s of listed) releaseStudent(single, ctx, s.id, { left: true })
    markStudentsLeft(db, ctx, listed)
    for (const table of ['student', 'assignment', 'lock', 'code_history'])
      expect(db.all(`SELECT * FROM ${table} ORDER BY id`), table).toEqual(
        single.all(`SELECT * FROM ${table} ORDER BY id`)
      )
    const statuses = db.all<{ code_status: string }>(
      `SELECT code_status FROM lock WHERE locker_id IN (${listed.map((s) => `'${s.lockerId}'`).join(',')})`
    )
    expect(statuses.map((x) => x.code_status)).toEqual(Array(4).fill('needs_new_code'))
  })

  it('counts a shared locker once', async () => {
    const { db, ctx } = await allocatedDemo()
    const [a, b] = holders(db, 2) as [{ id: string; lockerId: string }, { id: string }]
    db.run('UPDATE locker SET capacity = 2 WHERE id = $id', { $id: a.lockerId })
    moveStudent(db, ctx, b.id, a.lockerId)
    flag(db, [a.id, b.id])
    expect(markStudentsLeft(db, ctx, [a, { id: b.id, lockerId: a.lockerId }])).toMatchObject({
      left: 2,
      lockers: 1
    })
  })

  it('leaves alone anyone who has come back, already left, or been removed', async () => {
    const { db, ctx } = await allocatedDemo()
    const [back, gone, still] = holders(db, 3) as [
      { id: string; lockerId: string },
      { id: string; lockerId: string },
      { id: string; lockerId: string }
    ]
    flag(db, [back.id, gone.id, still.id])
    markStillHere(db, ctx, back.id)
    releaseStudent(db, ctx, gone.id, { left: true })
    const leftAt = (): unknown =>
      db.get('SELECT left_at, updated_at FROM student WHERE id = $id', { $id: gone.id })
    const before = leftAt()
    ctx.advance(86_400_000)
    expect(
      markStudentsLeft(db, ctx, [back, gone, still, { id: 'not-in-this-file', lockerId: null }])
    ).toEqual({ left: 1, lockers: 1, notMarked: 3 })
    expect(active(db, back.id)).toBe(true)
    expect(currentAssignment(db, back.id)?.lockerId).toBe(back.lockerId)
    expect(leftAt()).toEqual(before)
  })

  it('never frees a locker the person was not shown', async () => {
    const { db, ctx } = await allocatedDemo()
    const [moved, given, still] = holders(db, 3) as [
      { id: string; lockerId: string },
      { id: string; lockerId: string },
      { id: string; lockerId: string }
    ]
    flag(db, [moved.id, given.id, still.id])
    const to = suggestLocker(db, moved.id)!.lockerId
    moveStudent(db, ctx, moved.id, to)
    // "given" was listed with no locker, and has one now.
    expect(markStudentsLeft(db, ctx, [moved, { id: given.id, lockerId: null }, still])).toEqual({
      left: 1,
      lockers: 1,
      notMarked: 2
    })
    expect(currentAssignment(db, moved.id)?.lockerId).toBe(to)
    expect(currentAssignment(db, given.id)?.lockerId).toBe(given.lockerId)
  })

  it('marks a student whose listed locker was already taken back', async () => {
    const { db, ctx } = await allocatedDemo()
    const [s] = holders(db, 1) as [{ id: string; lockerId: string }]
    flag(db, [s.id])
    releaseStudent(db, ctx, s.id, { left: false })
    const other = holders(db, 1)[0]!
    assignStudent(
      db,
      ctx,
      db.get<{ id: string }>("SELECT id FROM student WHERE group_code = 'ZZZ' LIMIT 1")!.id,
      s.lockerId
    )
    expect(markStudentsLeft(db, ctx, [s])).toEqual({ left: 1, lockers: 0, notMarked: 0 })
    // Whoever has that locker now keeps it.
    expect(
      db.all("SELECT 1 FROM assignment WHERE locker_id = $l AND status = 'current'", {
        $l: s.lockerId
      })
    ).toHaveLength(1)
    expect(active(db, other.id)).toBe(true)
  })

  it('refuses, and changes nothing, when nobody listed is a possible leaver now', async () => {
    const { db, ctx } = await allocatedDemo()
    const listed = holders(db, 2)
    expect(() => markStudentsLeft(db, ctx, listed)).toThrow(/nothing was changed/)
    expect(listed.every((s) => active(db, s.id))).toBe(true)
  })
})

describe('Mark all as left, through the open file', () => {
  const h = lockerHandlers['students.markLeft']
  if (h.kind !== 'write') throw new Error('students.markLeft must be a write')
  const write = h
  registerRpc(() => null as unknown as DataFileSession, lockerHandlers as unknown as Handlers)

  async function schoolFile() {
    const dir = tempDir()
    const path = join(dir, 'Locker data.lockers')
    const { db } = await allocatedDemo()
    const listed = holders(db, 3)
    flag(
      db,
      listed.map((s) => s.id)
    )
    writeFileSync(path, db.export())
    return { dir, path, listed }
  }

  function open(dir: string, name: string): DataFileSession {
    return new DataFileSession({
      fs: nodeFs,
      appVersion: '0.6.0',
      operator: () => ({ operator: name, machine: `${name}-PC` }),
      now: () => new Date('2026-10-06T09:12:00Z'),
      randomSuffix: () => 'synthetic',
      localBackupRoot: join(dir, `backups-${name}`),
      sessionId: name,
      pid: 1,
      env: { home: join(dir, 'home'), tmpDir: join(dir, 'not-tmp'), platform: 'darwin' },
      timers: {
        setTimeout: () => 0 as unknown as ReturnType<typeof setTimeout>,
        clearTimeout: () => undefined
      }
    })
  }

  const markAll = (s: DataFileSession, students: { id: string; lockerId: string | null }[]) =>
    s.write(
      (r: { left: number; lockers: number; notMarked: number }) => write.audit({ students }, r),
      (db, ctx) => write.run(db, ctx, { students }),
      { method: 'students.markLeft', params: { students } }
    )

  it('is one history entry, and one Undo puts everyone back', async () => {
    const { dir, path, listed } = await schoolFile()
    const s = open(dir, 'Dave')
    expect(await s.open(path)).toEqual({ ok: true })
    const entries = () =>
      s.read((db) =>
        db.all<{ action: string; after: string }>(
          "SELECT action, after FROM audit_log WHERE action LIKE 'student%left%'"
        )
      )
    const before = entries().length
    markAll(s, listed)
    expect(entries()).toHaveLength(before + 1)
    const last = entries().at(-1)!
    expect(last.action).toBe('students.marked_left')
    expect(JSON.parse(last.after)).toEqual({ left: 3, lockers: 3, notMarked: 0 })

    expect(await s.undo()).toEqual({ ok: true })
    s.read((db) => {
      expect(studentCounts(db).possibleLeavers).toBe(3)
      for (const x of listed) expect(currentAssignment(db, x.id)?.lockerId).toBe(x.lockerId)
      expect(db.all("SELECT 1 FROM lock WHERE code_status = 'needs_new_code'")).toEqual([])
    })
    await s.close()
  })

  it('is refused on a read-only computer', async () => {
    const { dir, path, listed } = await schoolFile()
    const editor = open(dir, 'Dave')
    await editor.open(path)
    const reader = open(dir, 'Hannah')
    await reader.open(path)
    expect(() => markAll(reader, listed)).toThrow(/read-only/)
    reader.read((db) => expect(studentCounts(db).possibleLeavers).toBe(3))
    await reader.close()
    await editor.close()
  })

  it('added to another version of the file, it leaves alone a student who came back there', async () => {
    const { dir, path, listed } = await schoolFile()
    const s = open(dir, 'Dave')
    await s.open(path)
    const other = await Db.fromBytes(new Uint8Array(readFileSync(path)))
    markStillHere(other, testContext(), listed[0]!.id)
    writeFileSync(path, other.export())
    markAll(s, listed)
    await s.flush()
    const state = s.state
    if (state.status !== 'open' || !state.conflict) throw new Error('expected a conflict')
    expect(state.conflict.myChanges.map((c) => c.canAdd)).toEqual([true])
    expect(await s.mergeConflict([0], replayChange)).toEqual({ ok: true, added: 1, skipped: [] })
    s.read((db) => {
      expect(active(db, listed[0]!.id)).toBe(true)
      expect(currentAssignment(db, listed[0]!.id)?.lockerId).toBe(listed[0]!.lockerId)
      expect(active(db, listed[1]!.id)).toBe(false)
      expect(active(db, listed[2]!.id)).toBe(false)
    })
    await s.close()
  })
})

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOCK, type LockType } from '../../src/shared/locks'
import { rpcParams } from '../../src/shared/rpc'
import { codeKey, decryptCode } from '../../src/main/codes/cipher'
import { seededSource } from '../../src/main/codes/random'
import { LockerDb } from '../../src/main/db/db'
import { LATEST_SCHEMA_VERSION } from '../../src/main/db/migrate'
import { nodeFs } from '../../src/main/file/fsPort'
import { DataFileSession } from '../../src/main/file/session'
import { exportWorkbook, importWorkbook } from '../../src/main/portable/workbook'
import { noteOpenFile, setPin, unlockCodes } from '../../src/main/privacy'
import { releaseStudent } from '../../src/main/repos/assignments'
import {
  codeRules,
  inCodeBatch,
  issueCode,
  lockForLocker,
  lockersWithAnyCode,
  markResetDone,
  markResetDoneMany,
  previousCodes,
  resetTasks,
  setCodeRules,
  takenCodes
} from '../../src/main/repos/codes'
import { addKeyEvent, keyInfo, setKeyNumber } from '../../src/main/repos/keys'
import { labelRecords, recordPrintJob } from '../../src/main/repos/labels'
import { letterSet } from '../../src/main/repos/letters'
import { archiveLocker, listLockers } from '../../src/main/repos/locations'
import { replaceLock } from '../../src/main/repos/locks'
import { listProblems } from '../../src/main/repos/problems'
import { recordOnZero } from '../../src/main/repos/rollover'
import { buildReport } from '../../src/main/reports/build'
import { lockerHandlers } from '../../src/main/rpc/lockerHandlers'
import { allocatedDemo } from './fixtures'
import { testContext } from './helpers'
import { tempDir } from './file/tmp'

// "Replace this lock": a lost, cut or swapped lock on one locker. The new lock is a new
// row; the old row keeps its locker, so two rows share a locker and only one is current.
// Every school here is SYNTHETIC.

vi.mock('electron', () => ({ ipcMain: { handle: () => undefined } }))
vi.mock('electron-log/main', () => ({
  default: { info: () => undefined, warn: () => undefined, error: () => undefined }
}))

const h = lockerHandlers['locks.replace']
if (h.kind !== 'write') throw new Error('locks.replace must be a write')
const write = h

interface Row {
  id: string
  type: LockType
  status: string
  locker_id: string | null
  serial_number: string | null
  code_status: string
  code_cipher: Uint8Array | null
}

const rows = (db: LockerDb, lockerId: string): Row[] =>
  db.all<Row>('SELECT * FROM lock WHERE locker_id = $l ORDER BY rowid', { $l: lockerId })

const codeOf = (db: LockerDb, r: Pick<Row, 'code_cipher'>): string | null =>
  decryptCode(codeKey(db), r.code_cipher)

const held = (db: LockerDb, n = 0) => {
  const l = listLockers(db).filter((x) => x.holders.length > 0)[n]!
  return { id: l.id, number: l.number, studentId: l.holders[0]!.studentId }
}

const settable = { ...DEFAULT_LOCK, type: 'combination_padlock_settable' as const }
const fixed = { ...DEFAULT_LOCK, type: 'combination_padlock_fixed' as const }
const keyed = { ...DEFAULT_LOCK, type: 'keyed_padlock' as const }
const list = { group: null, since: null, includeCodes: false }
const plain = { old: 'lost' as const, code: null, serial: null }

async function school() {
  const s = await allocatedDemo()
  noteOpenFile(null)
  noteOpenFile('test-replace')
  s.ctx.advance(60_000)
  return s
}

describe('Replace this lock', () => {
  it('puts a new lock on the locker and marks the old one', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const old = rows(db, l.id)[0]!
    const oldCode = codeOf(db, old)!
    const total = db.all('SELECT 1 FROM lock').length
    replaceLock(db, ctx, l.id, { ...plain, lock: settable, serial: ' SN-9 ' })
    const [was, now] = rows(db, l.id) as [Row, Row]
    expect(db.all('SELECT 1 FROM lock')).toHaveLength(total + 1)
    expect(was).toMatchObject({ id: old.id, status: 'lost', type: old.type })
    expect(codeOf(db, was)).toBe(oldCode)
    expect(now).toMatchObject({
      type: 'combination_padlock_settable',
      status: 'in_use',
      serial_number: 'SN-9',
      code_status: 'set'
    })
    expect(codeOf(db, now)).toMatch(/^\d{4}$/)
    expect(codeOf(db, now)).not.toBe(oldCode)
    expect(lockForLocker(db, l.id)?.id).toBe(now.id)
    const history = db.all<{ lock_id: string; to_date: string | null; reason: string }>(
      'SELECT lock_id, to_date, reason FROM code_history WHERE lock_id IN ($a, $b)',
      { $a: was.id, $b: now.id }
    )
    expect(history.filter((x) => x.to_date === null)).toEqual([
      { lock_id: now.id, to_date: null, reason: 'issued' }
    ])
    expect(db.userVersion).toBe(LATEST_SCHEMA_VERSION)
  })

  it.each(['lost', 'broken', 'retired'] as const)('records the old lock as %s', async (old) => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, old, lock: settable })
    expect(rows(db, l.id).map((r) => r.status)).toEqual([old, 'in_use'])
  })

  it('on a spare locker leaves the new lock on 0 0 0 0 until someone gets it', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    releaseStudent(db, ctx, l.studentId, { left: false })
    expect(resetTasks(db).some((t) => t.lockerId === l.id)).toBe(true)
    expect(replaceLock(db, ctx, l.id, { ...plain, lock: settable })).toEqual({ code: null })
    expect(rows(db, l.id)[1]!.code_status).toBe('reset_no_code')
    // The old lock is gone, so nobody has to reset it.
    expect(resetTasks(db).some((t) => t.lockerId === l.id)).toBe(false)
  })

  it('refuses a locker with no lock, and "no lock" as the new lock', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    db.run('UPDATE lock SET locker_id = NULL WHERE locker_id = $l', { $l: l.id })
    expect(() => replaceLock(db, ctx, l.id, { ...plain, lock: settable })).toThrow(/no lock/)
    const params = { ...plain, lockerId: l.id, lock: { ...DEFAULT_LOCK, type: 'none' } }
    expect(rpcParams['locks.replace'].safeParse(params).success).toBe(false)
  })

  it('can be done twice, and only the last lock is current', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const codes = new Set([codeOf(db, rows(db, l.id)[0]!)])
    for (let i = 0; i < 3; i++) {
      ctx.advance(1000)
      codes.add(replaceLock(db, ctx, l.id, { ...plain, lock: settable }).code)
    }
    expect(codes.size).toBe(4)
    expect(rows(db, l.id).map((r) => r.status)).toEqual(['lost', 'lost', 'lost', 'in_use'])
  })
})

describe('Replacing between kinds of lock', () => {
  it('a fixed-code padlock by a resettable lock', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: fixed, code: '1 2 3 4', serial: 'SN-1' })
    ctx.advance(1000)
    const r = replaceLock(db, ctx, l.id, { ...plain, old: 'broken', lock: settable })
    const [, was, now] = rows(db, l.id) as [Row, Row, Row]
    expect(was).toMatchObject({ status: 'broken', serial_number: 'SN-1' })
    expect(codeOf(db, was)).toBe('1234')
    expect(codeOf(db, now)).toBe(r.code)
    expect(r.code).not.toBe('1234')
    // The old serial belongs to the old padlock.
    expect(now.serial_number).toBeNull()
  })

  it('a resettable lock by a fixed-code padlock, whose code is typed in', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    expect(replaceLock(db, ctx, l.id, { ...plain, lock: fixed, code: '1234' })).toEqual({
      code: null
    })
    const now = rows(db, l.id)[1]!
    expect(now).toMatchObject({ type: 'combination_padlock_fixed', code_status: 'set' })
    expect(codeOf(db, now)).toBe('1234')
    expect(db.get('SELECT reason FROM code_history WHERE lock_id = $id', { $id: now.id })).toEqual({
      reason: 'imported'
    })
  })

  it('a fixed-code padlock can have its code recorded later, and may have other dials', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: { ...fixed, dials: 3 } })
    expect(rows(db, l.id)[1]!.code_status).toBe('reset_no_code')
    replaceLock(db, ctx, l.id, { ...plain, lock: { ...fixed, dials: 3 }, code: '123' })
    expect(codeOf(db, rows(db, l.id)[2]!)).toBe('123')
  })

  it('a wrong code changes nothing at all', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const before = rows(db, l.id)
    expect(() => replaceLock(db, ctx, l.id, { ...plain, lock: fixed, code: '12' })).toThrow(
      /numbers from 0/
    )
    expect(() => replaceLock(db, ctx, l.id, { ...plain, lock: settable, code: '1234' })).toThrow(
      /fixed-code padlock/
    )
    expect(rows(db, l.id)).toEqual(before)
  })

  it('a keyed lock keeps its keys apart from the old one’s', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: keyed })
    const old = keyInfo(db, l.id)!
    setKeyNumber(db, ctx, old.lockId, 'K-1')
    const event = { event: 'issued', studentId: null, notes: null, amountCents: null } as const
    addKeyEvent(db, ctx, { lockId: old.lockId, ...event })
    replaceLock(db, ctx, l.id, { ...plain, lock: keyed })
    const now = keyInfo(db, l.id)!
    expect(now).toMatchObject({ keyNumber: null, keysOut: 0, events: [] })
    expect(now.lockId).not.toBe(old.lockId)
    expect(() => setKeyNumber(db, ctx, old.lockId, 'K-2')).toThrow(/replaced/)
    expect(() => addKeyEvent(db, ctx, { lockId: old.lockId, ...event })).toThrow(/replaced/)
    const report = buildReport(db, { ...list, id: 'key_register' })
    const lines = report.sections.flatMap((s) => s.rows).filter((r) => r.locker === l.number)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ key: '', out: '0' })
  })
})

describe('A replaced lock stays out of the way', () => {
  it('its code is not in use, but no new lock on that locker gets it', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const oldCode = codeOf(db, rows(db, l.id)[0]!)!
    replaceLock(db, ctx, l.id, { ...plain, lock: settable })
    const now = rows(db, l.id)[1]!
    expect(takenCodes(db, 'school').has(oldCode)).toBe(false)
    expect(takenCodes(db, 'school').has(codeOf(db, now)!)).toBe(true)
    expect(previousCodes(db, now.id, 3, ctx.now()).has(oldCode)).toBe(true)
    expect(listProblems(db).some((p) => p.id === 'duplicate-codes')).toBe(false)
  })

  it('a screen still showing the old lock cannot change it', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: settable })
    const before = rows(db, l.id)
    const old = before[0]!.id
    expect(() => markResetDone(db, ctx, old)).toThrow(/replaced/)
    expect(markResetDoneMany(db, ctx, [old])).toBe(0)
    expect(recordOnZero(db, ctx, [old])).toBe(0)
    expect(rows(db, l.id)).toEqual(before)
  })

  it('removing the locker frees the new lock only', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: settable })
    releaseStudent(db, ctx, l.studentId, { left: false })
    const [old, now] = rows(db, l.id) as [Row, Row]
    archiveLocker(db, ctx, l.id)
    const after = (id: string) =>
      db.get('SELECT status, locker_id FROM lock WHERE id = $id', { $id: id })
    expect(after(old.id)).toEqual({ status: 'lost', locker_id: l.id })
    expect(after(now.id)).toEqual({ status: 'spare', locker_id: null })
  })

  it('letters print the new code only, and are due again', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const all = letterSet(db, { mode: 'all' }, true)
    recordPrintJob(
      db,
      ctx,
      'letters',
      all.records.map((r) => r.lockerId)
    )
    ctx.advance(1000)
    expect(letterSet(db, { mode: 'changed' }, true).records).toEqual([])
    const r = replaceLock(db, ctx, l.id, { ...plain, lock: settable })
    const due = letterSet(db, { mode: 'changed' }, true)
    expect(due.records.map((x) => x.lockerId)).toEqual([l.id])
    expect([...due.codes.values()]).toEqual([r.code])
    expect(letterSet(db, { mode: 'all' }, true).records).toHaveLength(all.records.length)
  })

  it('a letter is due after a change to a keyed lock too', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const all = letterSet(db, { mode: 'all' }, true)
    recordPrintJob(
      db,
      ctx,
      'letters',
      all.records.map((r) => r.lockerId)
    )
    ctx.advance(1000)
    replaceLock(db, ctx, l.id, { ...plain, lock: keyed })
    const due = letterSet(db, { mode: 'changed' }, true)
    expect(due.records.map((x) => [x.lockerId, x.kind])).toEqual([[l.id, 'keyed']])
    expect(due.codes.size).toBe(0)
  })

  it('labels and lists have the locker once, with the new code', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const oldCode = codeOf(db, rows(db, l.id)[0]!)!
    const labels = labelRecords(db, { mode: 'all' }, true)
    const r = replaceLock(db, ctx, l.id, { ...plain, lock: settable })
    expect(labelRecords(db, { mode: 'all' }, true)).toEqual(labels)
    // Everything a label prints. The two random IDs are left out: they can hold any digits.
    const printed = labels.map((x) => ({ ...x, lockerId: null, qrId: null }))
    expect(JSON.stringify(printed)).not.toContain(oldCode)
    const report = buildReport(db, { ...list, id: 'master', includeCodes: true })
    const lines = report.sections.flatMap((s) => s.rows).filter((x) => x.locker === l.number)
    expect(lines.map((x) => x.code)).toEqual([r.code])
    expect(listLockers(db).filter((x) => x.id === l.id)).toMatchObject([
      { lockType: 'combination_padlock_settable', codeStatus: 'set' }
    ])
  })
})

describe('Replacing inside a batch of codes', () => {
  it.each(['school', 'area'] as const)(
    'gives the same codes (unique by %s)',
    async (uniqueness) => {
      const { db } = await school()
      const ctx = testContext('2026-10-07T00:00:00Z')
      setCodeRules(db, ctx, { ...codeRules(db), uniqueness })
      db.run("UPDATE code_set_entry SET status = 'void' WHERE status = 'available'")
      const bytes = db.export()
      const [one, two] = [await LockerDb.fromBytes(bytes), await LockerDb.fromBytes(bytes)]
      const lockers = listLockers(one)
        .filter((l) => l.holders.length > 0)
        .slice(0, 40)
      const run = (d: LockerDb): (string | null)[] => {
        const source = seededSource('replace')
        return lockers.flatMap((l, i) => [
          issueCode(d, ctx, lockForLocker(d, lockers[(i + 7) % 40]!.id)!.id, 'compromised', source),
          replaceLock(d, ctx, l.id, { ...plain, lock: settable }, source).code
        ])
      }
      const a = run(one)
      const b = inCodeBatch(two, () => run(two))
      expect(b).toEqual(a)
      const inUse = two
        .all<Row>("SELECT * FROM lock WHERE status = 'in_use' AND code_cipher IS NOT NULL")
        .map((r) => codeOf(two, r))
      if (uniqueness === 'school') expect(new Set(inUse).size).toBe(inUse.length)
    }
  )

  it('stops counting the old code at once, and counts the new one', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    inCodeBatch(db, () => {
      issueCode(db, ctx, lockForLocker(db, held(db, 1).id)!.id, 'compromised')
      const { code } = replaceLock(db, ctx, l.id, { ...plain, lock: settable })
      const others = Array.from({ length: 60 }, (_, i) =>
        issueCode(db, ctx, lockForLocker(db, held(db, i + 2).id)!.id, 'compromised')
      )
      expect(others).not.toContain(code)
      expect(new Set(others).size).toBe(60)
    })
  })
})

describe('Exports after a lock was replaced', () => {
  const info = (includeCodes: boolean) => ({
    operator: 'Test Operator',
    appVersion: '0.6.0',
    includeCodes,
    now: new Date('2026-10-06T10:00:00Z')
  })

  it('a full export and rebuild keeps both locks right', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: settable, serial: 'SN-2' })
    const shape = (d: LockerDb) =>
      rows(d, l.id)
        .map((r) => ({ id: r.id, status: r.status, serial: r.serial_number, code: codeOf(d, r) }))
        .sort((a, b) => a.id.localeCompare(b.id))
    const back = await importWorkbook(await exportWorkbook(db, info(true)), testContext())
    expect(shape(back.db)).toEqual(shape(db))
    expect(lockForLocker(back.db, l.id)?.id).toBe(lockForLocker(db, l.id)?.id)
    expect(letterSet(back.db, { mode: 'all' }, true).codes).toEqual(
      letterSet(db, { mode: 'all' }, true).codes
    )
    expect(back.db.foreignKeyProblems()).toBe(0)
  })

  it('without codes, no code of either lock comes back, and only the new one needs one', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: settable })
    const back = await importWorkbook(await exportWorkbook(db, info(false)), testContext())
    expect(rows(back.db, l.id).map((r) => r.code_cipher)).toEqual([null, null])
    expect(resetTasks(back.db).filter((t) => t.lockerId === l.id)).toHaveLength(1)
  })

  it('an export with codes is still logged for a locker whose old lock had the only code', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    db.run('DELETE FROM code_set_entry')
    replaceLock(db, ctx, l.id, { ...plain, lock: keyed })
    expect(lockersWithAnyCode(db)).toContain(l.id)
  })
})

describe('Replace this lock, as asked for by the window', () => {
  const reveals = (db: LockerDb, lockerId: string): number =>
    db.all('SELECT 1 FROM code_reveal_log WHERE locker_id = $l', { $l: lockerId }).length

  it('logs the new code it shows as a reveal, and nothing when it shows none', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    const before = reveals(db, l.id)
    const r = write.run(db, ctx, { ...plain, lockerId: l.id, lock: settable })
    expect(r).toEqual({ code: codeOf(db, rows(db, l.id)[1]!), issued: true })
    expect(reveals(db, l.id)).toBe(before + 1)
    write.run(db, ctx, { ...plain, lockerId: l.id, lock: fixed, code: '1234' })
    expect(reveals(db, l.id)).toBe(before + 1)
  })

  it('with a PIN, withholds an issued code and refuses a typed one until unlocked', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    setPin(db, ctx, '4821', null)
    noteOpenFile(null)
    noteOpenFile('test-replace-pin')
    const before = reveals(db, l.id)
    expect(write.run(db, ctx, { ...plain, lockerId: l.id, lock: settable })).toEqual({
      code: null,
      issued: true
    })
    expect(reveals(db, l.id)).toBe(before)
    const typed = { ...plain, lockerId: l.id, lock: fixed, code: '1234' }
    expect(() => write.run(db, ctx, typed)).toThrow(/PIN/)
    expect(rows(db, l.id)).toHaveLength(2)
    unlockCodes(db, '4821')
    expect(write.run(db, ctx, typed)).toEqual({ code: null, issued: false })
  })

  async function schoolFile() {
    const dir = tempDir()
    const path = join(dir, 'Locker data.lockers')
    const { db } = await allocatedDemo()
    const l = held(db)
    const before = rows(db, l.id)
    writeFileSync(path, db.export())
    return { dir, path, l, before }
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

  const replace = (s: DataFileSession, params: Parameters<typeof write.run>[2]) =>
    s.write(
      (r: { code: string | null; issued: boolean }) => write.audit(params, r),
      (db, ctx) => write.run(db, ctx, params),
      { method: 'locks.replace', params }
    )

  it('is one history entry with no code in it, and Undo brings the old lock back', async () => {
    const { dir, path, l, before } = await schoolFile()
    const s = open(dir, 'Dave')
    expect(await s.open(path)).toEqual({ ok: true })
    replace(s, { ...plain, lockerId: l.id, lock: fixed, code: '9173', serial: 'SN-3' })
    const lines = s.read((db) =>
      db.all<{ entity_id: string; after: string }>(
        "SELECT entity_id, after FROM audit_log WHERE action = 'lock.replaced'"
      )
    )
    expect(lines).toHaveLength(1)
    expect(lines[0]!.entity_id).toBe(l.id)
    expect(JSON.parse(lines[0]!.after)).toEqual({
      oldLock: 'lost',
      newLock: 'combination_padlock_fixed',
      serial: 'SN-3'
    })
    expect(await s.undo()).toEqual({ ok: true })
    s.read((db) => expect(rows(db, l.id)).toEqual(before))
    await s.close()
  })

  it('is refused on a read-only computer', async () => {
    const { dir, path, l } = await schoolFile()
    const editor = open(dir, 'Dave')
    await editor.open(path)
    const reader = open(dir, 'Hannah')
    await reader.open(path)
    expect(() => replace(reader, { ...plain, lockerId: l.id, lock: settable })).toThrow(/read-only/)
    await reader.close()
    await editor.close()
  })
})

describe('Record a new padlock (codes.setFixed)', () => {
  it('does not keep the old serial when the new one is left blank', async () => {
    const { db, ctx } = await school()
    const l = held(db)
    replaceLock(db, ctx, l.id, { ...plain, lock: fixed, code: '1234', serial: 'SN-OLD' })
    const set = lockerHandlers['codes.setFixed']
    if (set.kind !== 'write') throw new Error('codes.setFixed must be a write')
    set.run(db, ctx, { lockerId: l.id, code: '5678', serial: null })
    expect(rows(db, l.id)[1]!.serial_number).toBeNull()
  })
})

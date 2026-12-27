import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOCK } from '../../src/shared/locks'
import { codeKey, decryptCode } from '../../src/main/codes/cipher'
import { LockerDb } from '../../src/main/db/db'
import { nodeFs } from '../../src/main/file/fsPort'
import { DataFileSession } from '../../src/main/file/session'
import { releaseStudent } from '../../src/main/repos/assignments'
import { archiveLocker, listLockers } from '../../src/main/repos/locations'
import { replaceLock } from '../../src/main/repos/locks'
import { registerRpc, replayChange, type Handlers } from '../../src/main/rpc/registry'
import { lockerHandlers } from '../../src/main/rpc/lockerHandlers'
import { allocatedDemo } from './fixtures'
import { testContext } from './helpers'
import { tempDir } from './file/tmp'

// Two versions of one file, both changing the same lock. Adding this computer's change to
// the other version must never replace, or put a code on, a lock the person was not shown.
// Every school here is SYNTHETIC.

vi.mock('electron', () => ({ ipcMain: { handle: () => undefined } }))
vi.mock('electron-log/main', () => ({
  default: { info: () => undefined, warn: () => undefined, error: () => undefined }
}))
registerRpc(() => null as unknown as DataFileSession, lockerHandlers as unknown as Handlers)

const settable = { ...DEFAULT_LOCK, type: 'combination_padlock_settable' as const }
const fixed = { ...DEFAULT_LOCK, type: 'combination_padlock_fixed' as const }

type Method = 'locks.replace' | 'codes.setFixed'

function change(s: DataFileSession, method: Method, params: object): void {
  const h = lockerHandlers[method]
  if (h.kind !== 'write') throw new Error(`${method} must be a write`)
  s.write(
    (r) => h.audit(params as never, r as never),
    (db, ctx) => h.run(db, ctx, params as never),
    { method, params }
  )
}

const locks = (db: LockerDb, lockerId: string) =>
  db.all('SELECT * FROM lock WHERE locker_id = $l ORDER BY rowid', { $l: lockerId })

/**
 * One held locker, its lock a fixed padlock with a serial. `theirs` changes the version on
 * disk, `mine` the open one, and then mine is added to theirs.
 */
async function merge(
  theirs: (db: LockerDb, l: { id: string; studentId: string }) => void,
  mine: (s: DataFileSession, l: { id: string; lockId: string }) => void
) {
  const dir = tempDir()
  const path = join(dir, 'Locker data.lockers')
  const { db: start, ctx } = await allocatedDemo()
  const first = listLockers(start).find((x) => x.holders.length > 0)!
  replaceLock(start, ctx, first.id, { old: 'lost', lock: fixed, code: '1234', serial: 'SN-1' })
  const l = listLockers(start).find((x) => x.id === first.id)!
  writeFileSync(path, start.export())
  const s = new DataFileSession({
    fs: nodeFs,
    appVersion: '0.6.0',
    operator: () => ({ operator: 'Dave', machine: 'Dave-PC' }),
    now: () => new Date('2026-10-06T09:12:00Z'),
    randomSuffix: () => 'synthetic',
    localBackupRoot: join(dir, 'backups'),
    sessionId: 'Dave',
    pid: 1,
    env: { home: join(dir, 'home'), tmpDir: join(dir, 'not-tmp'), platform: 'darwin' },
    timers: {
      setTimeout: () => 0 as unknown as ReturnType<typeof setTimeout>,
      clearTimeout: () => undefined
    }
  })
  expect(await s.open(path)).toEqual({ ok: true })
  const other = await LockerDb.fromBytes(new Uint8Array(readFileSync(path)))
  theirs(other, { id: l.id, studentId: l.holders[0]!.studentId })
  const disk = locks(other, l.id)
  writeFileSync(path, other.export())
  mine(s, { id: l.id, lockId: l.lockId! })
  await s.flush()
  const state = s.state
  if (state.status !== 'open' || !state.conflict) throw new Error('expected a conflict')
  expect(state.conflict.myChanges.map((c) => c.canAdd)).toEqual([true])
  const result = await s.mergeConflict([0], replayChange)
  const after = s.read((db) => ({
    locks: locks(db, l.id),
    shown: listLockers(db).find((x) => x.id === l.id) ?? null,
    codes: (locks(db, l.id) as { code_cipher: Uint8Array | null }[]).map((r) =>
      decryptCode(codeKey(db), r.code_cipher)
    )
  }))
  await s.close()
  return { result, disk, after }
}

const theyReplace = (db: LockerDb, l: { id: string }): void => {
  replaceLock(db, testContext(), l.id, { old: 'broken', lock: fixed, code: '5678', serial: 'SN-2' })
}

const skipped = (action: string) => ({
  ok: true,
  added: 0,
  skipped: [{ action, message: expect.stringMatching(/already been replaced or removed/) }]
})

describe('Replace this lock, added to another version of the file', () => {
  const replaceMine = (s: DataFileSession, l: { id: string; lockId: string }): void =>
    change(s, 'locks.replace', {
      lockerId: l.id,
      lockId: l.lockId,
      old: 'lost',
      lock: settable,
      code: null,
      serial: null
    })

  it('is skipped, and said so, when that version replaced the same lock', async () => {
    const { result, disk, after } = await merge(theyReplace, replaceMine)
    expect(result).toEqual(skipped('lock.replaced'))
    // The lock from set-up, the one both people were shown, and exactly one new one.
    expect(after.locks).toHaveLength(3)
    expect(after.locks).toEqual(disk)
  })

  it('is skipped when that version removed the locker', async () => {
    const { result, disk, after } = await merge((db, l) => {
      releaseStudent(db, testContext(), l.studentId, { left: false })
      archiveLocker(db, testContext(), l.id)
    }, replaceMine)
    expect(result).toEqual(skipped('lock.replaced'))
    expect(after.locks).toEqual(disk)
  })

  it('is added when the lock is still the one shown', async () => {
    const { result, after } = await merge((db) => {
      db.run("UPDATE school SET short_name = 'SYNTHETIC'")
    }, replaceMine)
    expect(result).toEqual({ ok: true, added: 1, skipped: [] })
    expect(after.locks).toHaveLength(3)
    expect(after.shown?.lockType).toBe('combination_padlock_settable')
  })
})

describe('Record a new padlock, added to another version of the file', () => {
  it('never puts its code on the lock that replaced the one shown', async () => {
    const { result, disk, after } = await merge(theyReplace, (s, l) =>
      change(s, 'codes.setFixed', {
        lockerId: l.id,
        lockId: l.lockId,
        code: '9999',
        serial: null
      })
    )
    expect(result).toEqual(skipped('code.fixed_recorded'))
    expect(after.locks).toEqual(disk)
    expect(after.codes.at(-1)).toBe('5678')
    expect(after.shown).toMatchObject({ lockSerial: 'SN-2' })
  })
})

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LockerDb } from '../../src/main/db/db'
import { getMeta } from '../../src/main/db/context'
import { keepPrivacy } from '../../src/main/file/carryForward'
import { nodeFs, type FsPort } from '../../src/main/file/fsPort'
import { exportWorkbook, importWorkbook } from '../../src/main/portable/workbook'
import { makePracticeCopy } from '../../src/main/practice'
import { Preferences } from '../../src/main/prefs/preferences'
import { allocatedDemo } from './fixtures'
import { tempDir } from './file/tmp'

// The wrong-PIN count belongs to this computer and to the PIN itself, so closing the file
// or the app, or making a copy that carries the same PIN, does not hand out five fresh
// guesses. All data here is SYNTHETIC.

const START = 1_800_000_000_000

/** Locker Manager as it is just after starting: nothing left in memory but the preferences. */
async function startApp(dir: string, fs?: FsPort) {
  vi.resetModules()
  const privacy = await import('../../src/main/privacy')
  const prefs = new Preferences(dir, fs)
  await prefs.load()
  privacy.keepPinTriesIn(prefs)
  privacy.noteOpenFile('school.lockers')
  return { ...privacy, prefs }
}

/** Waits until every preferences write so far has finished. */
async function written(prefs: Preferences): Promise<void> {
  await prefs.update((p) => p).catch(() => undefined)
}

function pinHash(db: LockerDb): string {
  const row = db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'privacy'")!
  return (JSON.parse(row.value) as { pinHash: string }).pinHash
}

const keyFor = (db: LockerDb): string => createHash('sha256').update(pinHash(db)).digest('hex')

async function schoolWithPin() {
  const { db, ctx } = await allocatedDemo()
  const dir = tempDir()
  const app = await startApp(dir)
  app.setPin(db, ctx, '4821', null)
  return { db, ctx, dir, app, id: keyFor(db) }
}

afterEach(() => vi.resetModules())

describe('the wrong-PIN limit on this computer', () => {
  it('is still waiting after the file is closed and opened again and the app restarted', async () => {
    const { db, dir, app } = await schoolWithPin()
    for (let i = 0; i < 5; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    app.noteOpenFile(null)
    app.noteOpenFile('school.lockers')
    expect(() => app.unlockCodes(db, '4821', START + 1000)).toThrow(/Too many/)
    await written(app.prefs)

    const again = await startApp(dir)
    expect(() => again.unlockCodes(db, '4821', START + 2000)).toThrow(/Try again in 28 seconds/)
    expect(again.unlockCodes(db, '4821', START + 30_000).unlocked).toBe(true)
  })

  it('counts wrong tries made before closing the file, and before closing the app', async () => {
    const { db, ctx, dir, app } = await schoolWithPin()
    for (let i = 0; i < 2; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    app.noteOpenFile(null)
    app.noteOpenFile('school.lockers')
    for (let i = 0; i < 2; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    await written(app.prefs)

    const again = await startApp(dir)
    // The fifth wrong try, this time by way of changing the PIN.
    expect(() => again.setPin(db, ctx, '1111', '0000', START)).toThrow(/current PIN/)
    expect(() => again.unlockCodes(db, '4821', START + 1)).toThrow(/Too many/)
  })

  it('a right PIN clears the count, and being unlocked is never kept', async () => {
    const { db, dir, app, id } = await schoolWithPin()
    expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    expect(app.prefs.get().pinTries[id]).toEqual({ failures: 1, waitUntil: 0 })
    expect(app.unlockCodes(db, '4821', START).unlocked).toBe(true)
    await written(app.prefs)
    const saved = readFileSync(join(dir, 'preferences.json'), 'utf8')
    expect(JSON.parse(saved).pinTries).toEqual({})
    expect(saved).not.toMatch(/unlock/i)
    const again = await startApp(dir)
    expect(again.privacyView(db, START + 1).unlocked).toBe(false)
  })

  it('files with different PINs have their own counts, and nothing is written in the file', async () => {
    const { db, app, id } = await schoolWithPin()
    const other = await allocatedDemo()
    app.setPin(other.db, other.ctx, '7777', null)
    const before = Buffer.from(db.export())
    for (let i = 0; i < 4; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    expect(Buffer.from(db.export()).equals(before)).toBe(true)
    expect(() => app.unlockCodes(other.db, '0000', START)).toThrow(/not right/)
    expect(app.unlockCodes(other.db, '7777', START).unlocked).toBe(true)
    expect(app.prefs.get().pinTries[id]?.failures).toBe(4)
  })

  it('a practice copy shares the count of the file it was made from, both ways', async () => {
    const { db, ctx, app } = await schoolWithPin()
    const copy = await makePracticeCopy(db.export(), ctx, { withCodes: false })
    expect(getMeta(copy, 'file_id')).not.toBe(getMeta(db, 'file_id'))
    for (let i = 0; i < 2; i++)
      expect(() => app.unlockCodes(copy, '0000', START)).toThrow(/not right/)
    app.noteOpenFile('school.lockers')
    for (let i = 0; i < 2; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    app.noteOpenFile('practice.lockers')
    expect(() => app.unlockCodes(copy, '0000', START)).toThrow(/not right/)
    expect(() => app.unlockCodes(db, '4821', START + 1)).toThrow(/Too many/)
    expect(() => app.unlockCodes(copy, '4821', START + 1)).toThrow(/Too many/)
  })

  it('a practice copy is still waiting after a restart', async () => {
    const { db, ctx, dir, app } = await schoolWithPin()
    for (let i = 0; i < 5; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    await written(app.prefs)
    const again = await startApp(dir)
    const copy = await makePracticeCopy(db.export(), ctx, { withCodes: false })
    expect(() => again.unlockCodes(copy, '4821', START + 1000)).toThrow(/Too many/)
  })

  it('a file rebuilt from an export with codes shares the count too', async () => {
    const { db, ctx, app } = await schoolWithPin()
    for (let i = 0; i < 4; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    const bytes = await exportWorkbook(db, {
      operator: 'Test Operator',
      appVersion: '0.0.0',
      includeCodes: true,
      now: new Date(START)
    })
    const { db: rebuilt } = await importWorkbook(bytes, ctx)
    expect(() => app.unlockCodes(rebuilt, '0000', START)).toThrow(/not right/)
    expect(() => app.unlockCodes(rebuilt, '4821', START + 1)).toThrow(/Too many/)
  })

  it('opening or restoring an older backup keeps the count of the PIN it asks for', async () => {
    const { db, ctx, app } = await schoolWithPin()
    // Opened from another place: the backup's bytes as they are.
    const backup = await LockerDb.fromBytes(db.export())
    const hashThen = pinHash(db)
    for (let i = 0; i < 4; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    app.noteOpenFile('opened backup.lockers')
    expect(() => app.unlockCodes(backup, '0000', START)).toThrow(/not right/)
    expect(() => app.unlockCodes(db, '4821', START + 1)).toThrow(/Too many/)

    // Restored over today's file: today's PIN is carried into it, and so is its count.
    app.setPin(db, ctx, '7777', '4821', START + 30_000)
    for (let i = 0; i < 4; i++)
      expect(() => app.unlockCodes(db, '0000', START + 30_000)).toThrow(/not right/)
    keepPrivacy(db, backup)
    expect(pinHash(backup)).not.toBe(hashThen)
    expect(() => app.unlockCodes(backup, '0000', START + 30_000)).toThrow(/not right/)
    expect(() => app.unlockCodes(backup, '7777', START + 30_001)).toThrow(/Too many/)
  })

  it('the preferences never hold the PIN hash, and changing the PIN leaves no old count', async () => {
    const { db, ctx, dir, app, id } = await schoolWithPin()
    expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    await written(app.prefs)
    const saved = readFileSync(join(dir, 'preferences.json'), 'utf8')
    expect(Object.keys((JSON.parse(saved) as { pinTries: object }).pinTries)).toEqual([id])
    const [, salt, hash] = pinHash(db).split('$')
    for (const secret of ['scrypt', salt!, hash!]) expect(saved).not.toContain(secret)
    app.setPin(db, ctx, '1111', '4821', START)
    expect(app.prefs.get().pinTries).toEqual({})
    expect(keyFor(db)).not.toBe(id)
  })

  it('a clock put back a year waits at most 30 seconds, then lets the right PIN in', async () => {
    const { db, dir, app } = await schoolWithPin()
    for (let i = 0; i < 5; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    await written(app.prefs)
    const again = await startApp(dir)
    const lastYear = START - 365 * 24 * 60 * 60 * 1000
    expect(() => again.unlockCodes(db, '4821', lastYear)).toThrow(/Try again in 30 seconds/)
    // The wait must run down, not start again at every try.
    expect(() => again.unlockCodes(db, '4821', lastYear + 10_000)).toThrow(/in 20 seconds/)
    expect(again.unlockCodes(db, '4821', lastYear + 30_000).unlocked).toBe(true)
  })

  it('still counts, without an error of its own, when the preferences cannot be written', async () => {
    const { db, ctx } = await allocatedDemo()
    const full: FsPort = {
      ...nodeFs,
      writeNewFileDurable: async () => {
        throw Object.assign(new Error('no space'), { code: 'ENOSPC' })
      }
    }
    const app = await startApp(tempDir(), full)
    app.setPin(db, ctx, '4821', null)
    for (let i = 0; i < 5; i++)
      expect(() => app.unlockCodes(db, '0000', START)).toThrow(/not right/)
    // An uncaught rejected write would fail this test run.
    await written(app.prefs)
    expect(() => app.unlockCodes(db, '4821', START + 1000)).toThrow(/Too many/)
  })

  it('reads odd saved values as no tries, keeping the operator name', async () => {
    const dir = tempDir()
    for (const pinTries of ['x', { a: { failures: -2, waitUntil: 'soon' } }, null]) {
      writeFileSync(
        join(dir, 'preferences.json'),
        JSON.stringify({ version: 1, operatorName: 'Hannah', pinTries })
      )
      const p = await new Preferences(dir).load()
      expect(p.pinTries).toEqual({})
      expect(p.operatorName).toBe('Hannah')
    }
  })
})

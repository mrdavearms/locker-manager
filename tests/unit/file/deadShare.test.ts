import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LockerDb } from '../../../src/main/db/db'
import { createNewDatabase } from '../../../src/main/db/newFile'
import { summarise } from '../../../src/main/db/summary'
import { readBackupFile } from '../../../src/main/file/backups'
import { notSavedDetail } from '../../../src/main/file/closeWording'
import { nodeFs, type FsPort } from '../../../src/main/file/fsPort'
import { lockPathFor } from '../../../src/main/file/lockFile'
import { DataFileSession, type SessionDeps } from '../../../src/main/file/session'
import { tempDir } from './tmp'

// A shared folder that stops answering, or a disk that is full, while there are changes
// that have not been saved: whatever happens, they are kept somewhere, and the app closes.

let n = 0
const suffix = (): string => `d${++n}`
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

type Call = { method: keyof FsPort; path: string }

/** The real file system, except that `fault` may hang (or throw in) any call it wants. */
function guardedFs(fault: (call: Call) => Promise<void> | undefined): FsPort {
  const wrap = <M extends keyof FsPort>(method: M): FsPort[M] =>
    (async (...args: unknown[]) => {
      await fault({ method, path: String(args[0]) })
      return (nodeFs[method] as (...a: unknown[]) => Promise<unknown>)(...args)
    }) as FsPort[M]
  return {
    readFile: wrap('readFile'),
    writeNewFileDurable: wrap('writeNewFileDurable'),
    rename: wrap('rename'),
    unlink: wrap('unlink'),
    stat: wrap('stat'),
    readdir: wrap('readdir'),
    mkdirp: wrap('mkdirp')
  }
}

const never = (): Promise<void> => new Promise<void>(() => undefined)
const fail = (code: string): Promise<void> =>
  Promise.reject(Object.assign(new Error('injected'), { code }))

interface Place {
  /** Holds the shared folder and this computer's own folder, side by side. */
  root: string
  share: string
  path: string
  local: string
}

async function place(): Promise<Place> {
  const root = tempDir()
  const share = join(root, 'share')
  await nodeFs.mkdirp(share)
  const path = join(share, 'Locker data.lockers')
  const db = await createNewDatabase(
    { operator: 'Setup', machine: 'SETUP-PC', now: () => new Date('2026-10-01T00:00:00Z') },
    { schoolName: 'SYNTHETIC High School', appVersion: '0.1.0' }
  )
  writeFileSync(path, db.export())
  db.close()
  return { root, share, path, local: join(root, 'local') }
}

function editor(p: Place, name: string, extra: Partial<SessionDeps> = {}): DataFileSession {
  return new DataFileSession({
    fs: nodeFs,
    appVersion: '0.1.0',
    operator: () => ({ operator: name, machine: `${name}-PC` }),
    now: () => new Date('2026-10-06T09:12:00Z'),
    randomSuffix: suffix,
    localBackupRoot: p.local,
    sessionId: `${name}-${suffix()}`,
    pid: 1,
    env: { home: join(p.root, 'home'), tmpDir: join(p.root, 'not-tmp'), platform: 'darwin' },
    timers: {
      setTimeout: () => ({}) as ReturnType<typeof setTimeout>,
      clearTimeout: () => undefined
    },
    saveWaitMs: 300,
    ...extra
  })
}

function rename(s: DataFileSession, name: string): void {
  s.write({ action: 'school.renamed', entity: 'school' }, (db) => {
    db.run('UPDATE school SET name = $n', { $n: name })
  })
}

const nameInMemory = (s: DataFileSession): string => s.read((db) => summarise(db).schoolName)

/** School names in this computer's own backups whose file name holds `label`. */
async function localBackups(p: Place, label: string): Promise<string[]> {
  if (!existsSync(p.local)) return []
  const names: string[] = []
  for (const id of readdirSync(p.local))
    for (const f of readdirSync(join(p.local, id)).filter((x) => x.includes(label))) {
      const read = await readBackupFile(nodeFs, join(p.local, id, f))
      if (!read.ok) throw new Error(`backup ${f} could not be read`)
      const db = await LockerDb.fromBytes(read.bytes)
      names.push(summarise(db).schoolName)
      db.close()
    }
  return names
}

const AT_CLOSE = 'unsaved changes at close'

describe('closing when the shared folder has stopped answering', () => {
  it('finishes, and keeps the changes as a backup on this computer', async () => {
    const p = await place()
    let dead = false
    const s = editor(p, 'Dave', {
      fs: guardedFs((c) => (dead && c.path.startsWith(p.share) ? never() : undefined))
    })
    await s.open(p.path)
    rename(s, 'SYNTHETIC Dead Share')
    dead = true
    const outcome = await Promise.race([s.close(), wait(5000).then(() => 'still closing')])
    expect(await localBackups(p, AT_CLOSE)).toEqual(['SYNTHETIC Dead Share'])
    expect(outcome).toMatch(/kept as a backup named "unsaved changes at close"/)
    expect(outcome).toMatch(/shared folder/)
    expect(s.isOpen).toBe(false)
  })

  it('finishes with nothing to save, though the edit lock cannot be given back', async () => {
    const p = await place()
    let dead = false
    const s = editor(p, 'Dave', {
      fs: guardedFs((c) => (dead && c.path.startsWith(p.share) ? never() : undefined))
    })
    await s.open(p.path)
    dead = true
    expect(await Promise.race([s.close(), wait(5000).then(() => 'still closing')])).toBeNull()
  })

  it('shares one time limit between the shared backup and the edit lock', async () => {
    const p = await place()
    let dead = false
    const s = editor(p, 'Dave', {
      saveWaitMs: 1000,
      fs: guardedFs((c) => (dead && c.path.startsWith(p.share) ? never() : undefined))
    })
    await s.open(p.path)
    rename(s, 'SYNTHETIC One Budget')
    dead = true
    // The question on screen comes after a first try at saving and the local backup.
    await s.flush(50)
    expect(await s.keepUnsavedChanges()).toBe(true)
    const started = Date.now()
    await s.close()
    // One limit is 1 second; a limit for each step would be 2 or 3.
    expect(Date.now() - started).toBeLessThan(1900)
  })

  it('keeps the changes on this computer before the question is asked, and only once', async () => {
    const p = await place()
    const s = editor(p, 'Dave', {
      fs: guardedFs((c) =>
        c.method === 'writeNewFileDurable' && c.path.startsWith(`${p.path}.tmp-`)
          ? fail('EIO')
          : undefined
      )
    })
    await s.open(p.path)
    rename(s, 'SYNTHETIC First')
    await s.flush()
    expect(await s.keepUnsavedChanges()).toBe(true)
    expect(await s.keepUnsavedChanges()).toBe(true)
    expect(await localBackups(p, AT_CLOSE)).toEqual(['SYNTHETIC First'])
    expect(s.hasUnsavedChanges).toBe(true)
    // Cancel, one more change, and close: the later change is kept too.
    rename(s, 'SYNTHETIC Second')
    await s.close()
    expect((await localBackups(p, AT_CLOSE)).sort()).toEqual([
      'SYNTHETIC First',
      'SYNTHETIC Second'
    ])
  })

  it('refuses a change made while the file is closing, rather than losing it', async () => {
    const p = await place()
    let dead = false
    const s = editor(p, 'Dave', {
      fs: guardedFs((c) => (dead && c.path.startsWith(p.share) ? never() : undefined))
    })
    await s.open(p.path)
    dead = true
    const closing = s.close()
    expect(() => rename(s, 'SYNTHETIC Too Late')).toThrow(/closing/)
    // A second request to close (window, then quit) waits for the first.
    await Promise.all([closing, s.close()])
    expect(s.isOpen).toBe(false)
  })
})

describe('an edit lock given back late', () => {
  const lockOf = (p: Place): { sessionId?: string } | null =>
    existsSync(lockPathFor(p.path))
      ? (JSON.parse(readFileSync(lockPathFor(p.path), 'utf8')) as { sessionId?: string })
      : null

  for (const step of ['readFile', 'unlink'] as const) {
    it(`cannot remove the lock of the file opened again (slow at ${step})`, async () => {
      const p = await place()
      let slow = false
      let answer = (): void => undefined
      const s = editor(p, 'Dave', {
        saveWaitMs: 100,
        fs: guardedFs((c) => {
          if (!slow || c.method !== step || c.path !== lockPathFor(p.path)) return undefined
          slow = false
          return new Promise<void>((r) => (answer = r))
        })
      })
      await s.open(p.path)
      slow = true
      await s.close()
      expect(await s.open(p.path)).toEqual({ ok: true })
      expect(s.state).toMatchObject({ mode: 'edit' })
      answer()
      await wait(300)
      expect(lockOf(p)).toMatchObject({ operator: 'Dave' })
      await s.close()
      expect(lockOf(p)).toBeNull()
    })
  }

  it('still removes the lock when the file was not opened again', async () => {
    const p = await place()
    let slow = false
    let answer = (): void => undefined
    const s = editor(p, 'Dave', {
      saveWaitMs: 100,
      fs: guardedFs((c) => {
        if (!slow || c.path !== lockPathFor(p.path)) return undefined
        slow = false
        return new Promise<void>((r) => (answer = r))
      })
    })
    await s.open(p.path)
    slow = true
    await s.close()
    expect(lockOf(p)).not.toBeNull()
    answer()
    await wait(300)
    expect(lockOf(p)).toBeNull()
  })
})

describe('a check of a closed file that answers late', () => {
  for (const mode of ['edit', 'read_only'] as const) {
    it(`never touches the file opened since (closed file was ${mode})`, async () => {
      const p = await place()
      const other = join(p.share, 'Other school.lockers')
      const db = await LockerDb.fromBytes(new Uint8Array(readFileSync(p.path)))
      db.run("UPDATE school SET name = 'SYNTHETIC Other School'")
      writeFileSync(other, db.export())
      db.close()
      const hannah = editor(p, 'Hannah')
      if (mode === 'read_only') await hannah.open(p.path)
      let slow = false
      let answer = (): void => undefined
      const dave = editor(p, 'Dave', {
        fs: guardedFs((c) => {
          if (!slow || c.method !== 'stat' || c.path !== p.path) return undefined
          slow = false
          return new Promise<void>((r) => (answer = r))
        })
      })
      await dave.open(p.path)
      // Someone changes the file, and the check that would notice gets no answer.
      const changed = await LockerDb.fromBytes(new Uint8Array(readFileSync(p.path)))
      changed.run("UPDATE school SET name = 'SYNTHETIC Changed Elsewhere'")
      writeFileSync(p.path, changed.export())
      changed.close()
      slow = true
      const check = dave.tick()
      await wait(100)
      expect(await dave.open(other)).toEqual({ ok: true })
      answer()
      await check
      expect(nameInMemory(dave)).toBe('SYNTHETIC Other School')
      expect(dave.state).toMatchObject({ mode: 'edit', conflict: null })
    })
  }
})

describe('someone takes over editing and no backup can be written', () => {
  /** Dave has unsaved changes, both backup places are full, and Hannah takes the lock. */
  async function lostWithNoBackup() {
    const p = await place()
    let full = true
    const clock = { t: Date.parse('2026-10-06T09:12:00Z') }
    const dave = editor(p, 'Dave', {
      now: () => new Date(clock.t),
      fs: guardedFs((c) =>
        full && c.method === 'writeNewFileDurable' && c.path.includes('unsaved changes')
          ? fail('ENOSPC')
          : undefined
      )
    })
    await dave.open(p.path)
    rename(dave, 'SYNTHETIC Only In Memory')
    await nodeFs.unlink(lockPathFor(p.path))
    const hannah = editor(p, 'Hannah')
    await hannah.open(p.path)
    rename(hannah, 'SYNTHETIC From Hannah')
    await hannah.flush()
    await dave.tick()
    return { p, dave, hannah, clock, makeRoom: () => (full = false) }
  }

  it('keeps this computer’s version in memory and says so', async () => {
    const { dave } = await lostWithNoBackup()
    expect(nameInMemory(dave)).toBe('SYNTHETIC Only In Memory')
    const st = dave.state
    if (st.status !== 'open') throw new Error('expected an open file')
    expect(st).toMatchObject({ mode: 'read_only', readOnly: { reason: 'lost_lock' }, dirty: true })
    expect(st.problems).toEqual([
      expect.objectContaining({
        kind: 'save_failed',
        message: expect.stringMatching(/no backup/i)
      })
    ])
  })

  it('later checks do not replace it with the version on disk', async () => {
    const { dave, hannah } = await lostWithNoBackup()
    rename(hannah, 'SYNTHETIC From Hannah Again')
    await hannah.flush()
    await dave.tick()
    await dave.tick()
    expect(nameInMemory(dave)).toBe('SYNTHETIC Only In Memory')
    expect(dave.hasUnsavedChanges).toBe(true)
  })

  it('taking over editing again waits until the changes are kept', async () => {
    const { p, dave, hannah, clock, makeRoom } = await lostWithNoBackup()
    await hannah.close()
    // Hannah's copy left a damaged lock behind, which may be taken over.
    writeFileSync(lockPathFor(p.path), 'damaged')
    await dave.tick()
    clock.t += 3 * 60_000
    await dave.tick()
    expect(dave.state).toMatchObject({ readOnly: { canTakeOver: true } })
    expect(await dave.takeOver()).toMatchObject({ ok: false, message: /backup/ })
    expect(nameInMemory(dave)).toBe('SYNTHETIC Only In Memory')
    makeRoom()
    expect(await dave.takeOver()).toEqual({ ok: true })
    expect(nameInMemory(dave)).toBe('SYNTHETIC From Hannah')
    expect(await localBackups(p, 'unsaved changes')).toEqual(['SYNTHETIC Only In Memory'])
  })

  it('tells the window that the changes are only here, until a backup is written', async () => {
    const { dave, makeRoom } = await lostWithNoBackup()
    expect(dave.state).toMatchObject({ unsavedOnlyHere: true })
    makeRoom()
    expect(await dave.keepUnsavedChanges()).toBe(true)
    expect(dave.state).toMatchObject({ unsavedOnlyHere: false, dirty: true, problems: [] })
  })

  it('ordinary unsaved changes are not described that way', async () => {
    const p = await place()
    const dave = editor(p, 'Dave')
    await dave.open(p.path)
    rename(dave, 'SYNTHETIC Not Saved Yet')
    expect(dave.state).toMatchObject({ unsavedOnlyHere: false, dirty: true })
  })

  it('starting to edit again waits until the changes are kept', async () => {
    const { p, dave, hannah, makeRoom } = await lostWithNoBackup()
    await hannah.close()
    await dave.tick()
    expect(dave.state).toMatchObject({ readOnly: { canStartEditing: true } })
    expect(await dave.startEditing()).toMatchObject({ ok: false, message: /backup/ })
    expect(nameInMemory(dave)).toBe('SYNTHETIC Only In Memory')
    makeRoom()
    expect(await dave.startEditing()).toEqual({ ok: true })
    expect(dave.state).toMatchObject({ mode: 'edit' })
    expect(nameInMemory(dave)).toBe('SYNTHETIC From Hannah')
    expect(await localBackups(p, 'unsaved changes')).toEqual(['SYNTHETIC Only In Memory'])
  })

  it('opening or creating another file waits until the changes are kept', async () => {
    const { p, dave, makeRoom } = await lostWithNoBackup()
    const other = join(p.share, 'Other.lockers')
    writeFileSync(other, readFileSync(p.path))
    expect(await dave.open(other)).toMatchObject({ ok: false, message: /backup/ })
    const fresh = await LockerDb.fromBytes(new Uint8Array(readFileSync(p.path)))
    const created = join(p.share, 'New.lockers')
    expect(await dave.createNew(created, fresh)).toMatchObject({ ok: false, message: /backup/ })
    expect(existsSync(created)).toBe(false)
    expect(nameInMemory(dave)).toBe('SYNTHETIC Only In Memory')
    makeRoom()
    expect(await dave.open(other)).toEqual({ ok: true })
    expect(await localBackups(p, 'unsaved changes')).toEqual(['SYNTHETIC Only In Memory'])
  })

  it('taking over editing with an old conflict still showing settles it', async () => {
    const p = await place()
    let full = true
    const clock = { t: Date.parse('2026-10-06T09:12:00Z') }
    const dave = editor(p, 'Dave', {
      now: () => new Date(clock.t),
      fs: guardedFs((c) =>
        full && c.method === 'writeNewFileDurable' && c.path.includes('unsaved changes')
          ? fail('ENOSPC')
          : undefined
      )
    })
    await dave.open(p.path)
    rename(dave, 'SYNTHETIC Mine')
    const theirs = await LockerDb.fromBytes(new Uint8Array(readFileSync(p.path)))
    theirs.run("UPDATE school SET name = 'SYNTHETIC Theirs'")
    writeFileSync(p.path, theirs.export())
    theirs.close()
    await dave.flush()
    await nodeFs.unlink(lockPathFor(p.path))
    const hannah = editor(p, 'Hannah')
    await hannah.open(p.path)
    await dave.tick()
    await hannah.close()
    writeFileSync(lockPathFor(p.path), 'damaged')
    await dave.tick()
    clock.t += 3 * 60_000
    await dave.tick()
    expect(dave.state).toMatchObject({
      readOnly: { canTakeOver: true },
      conflict: { reason: 'changed_on_disk' }
    })
    full = false
    expect(await dave.takeOver()).toEqual({ ok: true })
    expect(dave.state).toMatchObject({ mode: 'edit', conflict: null, dirty: false })
    expect(nameInMemory(dave)).toBe('SYNTHETIC Theirs')
    expect(await localBackups(p, 'unsaved changes')).toEqual(['SYNTHETIC Mine'])
  })

  it('closing still closes, tries the backup once more, and leaves the other lock alone', async () => {
    const { p, dave, makeRoom } = await lostWithNoBackup()
    makeRoom()
    expect(await dave.close()).toMatch(/kept as a backup/)
    expect(dave.isOpen).toBe(false)
    expect(await localBackups(p, AT_CLOSE)).toEqual(['SYNTHETIC Only In Memory'])
    expect(JSON.parse(readFileSync(lockPathFor(p.path), 'utf8'))).toMatchObject({
      operator: 'Hannah'
    })
  })

  it('closing still closes when there is no room anywhere, and says so', async () => {
    const { dave } = await lostWithNoBackup()
    expect(await dave.close()).toMatch(/No backup of them could be written/)
    expect(dave.isOpen).toBe(false)
  })

  it('at a Windows shutdown, keeps a backup but never writes the school’s file or lock', async () => {
    const { p, dave } = await lostWithNoBackup()
    const before = readFileSync(p.path)
    expect(dave.emergencyStop()).toMatchObject({
      unsaved: true,
      backup: expect.stringMatching(/unsaved changes at shutdown/)
    })
    expect(readFileSync(p.path).equals(before)).toBe(true)
    expect(existsSync(lockPathFor(p.path))).toBe(true)
  })
})

describe('the question asked when the changes cannot be saved', () => {
  it('only promises a backup that has been written', () => {
    expect(notSavedDetail({ kept: true, takenOver: false })).toMatch(/already kept as a backup/)
    for (const takenOver of [true, false]) {
      const none = notSavedDetail({ kept: false, takenOver })
      expect(none).toMatch(/could not be written/)
      expect(none).toMatch(/lost/)
    }
  })
})

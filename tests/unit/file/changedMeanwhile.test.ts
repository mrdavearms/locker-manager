import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LockerDb } from '../../../src/main/db/db'
import { createNewDatabase } from '../../../src/main/db/newFile'
import { summarise } from '../../../src/main/db/summary'
import { sharedBackupDir } from '../../../src/main/file/backups'
import { nodeFs, type FsPort } from '../../../src/main/file/fsPort'
import { lockPathFor } from '../../../src/main/file/lockFile'
import { restoreBackupFile } from '../../../src/main/file/restoreBackupFile'
import { DataFileSession } from '../../../src/main/file/session'
import { tempDir } from './tmp'

// Restoring, settling a conflict and sorting out a copy all wait for the disk part way
// through. Whatever happens in that time (someone takes over editing, a change is made
// here), the step must not carry on as if nothing had.

let n = 0
const suffix = (): string => `m${++n}`
const BACKUP = 'Locker data 2026-10-02 090000.lockers'
const COPY = 'Locker data-OFFICE-PC.lockers'

async function edit(path: string, fn: (db: LockerDb) => void, to = path): Promise<void> {
  const db = await LockerDb.fromBytes(new Uint8Array(readFileSync(path)))
  fn(db)
  writeFileSync(to, db.export())
  db.close()
}

const named = (name: string) => (db: LockerDb) =>
  db.run('UPDATE school SET name = $n', { $n: name })

async function opened(clock = { t: Date.parse('2026-10-06T09:12:00Z') }) {
  const dir = tempDir()
  const path = join(dir, 'Locker data.lockers')
  const db = await createNewDatabase(
    { operator: 'Setup', machine: 'SETUP-PC', now: () => new Date('2026-10-01T00:00:00Z') },
    { schoolName: 'SYNTHETIC Start', appVersion: '0.1.0' }
  )
  writeFileSync(path, db.export())
  db.close()
  await nodeFs.mkdirp(sharedBackupDir(path))
  await edit(path, named('SYNTHETIC Old Backup'), join(sharedBackupDir(path), BACKUP))
  await edit(path, named('SYNTHETIC The Copy'), join(dir, COPY))

  // Runs `fn` once, straight after the first call that matches.
  let hook: { method: keyof FsPort; match: (p: string) => boolean; fn: () => unknown } | null = null
  const after = <M extends keyof FsPort>(method: M): FsPort[M] =>
    (async (...args: unknown[]) => {
      const out = await (nodeFs[method] as (...a: unknown[]) => Promise<unknown>)(...args)
      if (hook?.method === method && hook.match(String(args[0]))) {
        const { fn } = hook
        hook = null
        await fn()
      }
      return out
    }) as FsPort[M]
  const fs: FsPort = {
    ...nodeFs,
    readFile: after('readFile'),
    writeNewFileDurable: after('writeNewFileDurable'),
    stat: after('stat')
  }
  const session = new DataFileSession({
    fs,
    appVersion: '0.1.0',
    operator: () => ({ operator: 'Dave', machine: 'DAVE-MAC' }),
    now: () => new Date(clock.t),
    randomSuffix: suffix,
    localBackupRoot: join(dir, 'local'),
    sessionId: suffix(),
    pid: 1,
    env: { home: join(dir, 'home'), tmpDir: join(dir, 'not-tmp'), platform: 'darwin' },
    timers: {
      setTimeout: () => ({}) as ReturnType<typeof setTimeout>,
      clearTimeout: () => undefined
    }
  })
  await session.open(path)
  const hannahLock = (): void =>
    writeFileSync(
      lockPathFor(path),
      JSON.stringify({
        format: 1,
        sessionId: 'hannah',
        operator: 'Hannah',
        computer: 'OFFICE-PC',
        appVersion: '0.1.0',
        pid: 2,
        startedAt: new Date(clock.t).toISOString(),
        heartbeatAt: new Date(clock.t).toISOString()
      })
    )
  return {
    dir,
    path,
    session,
    clock,
    fs,
    hannahLock,
    /** Hannah takes over editing, and this computer's heartbeat notices. */
    takenOver: async () => {
      hannahLock()
      await session.tick()
    },
    during: (label: string, fn: () => unknown, method: keyof FsPort = 'writeNewFileDurable') =>
      (hook = { method, match: (p) => p.includes(label), fn })
  }
}

function rename(s: DataFileSession, name: string): void {
  s.write({ action: 'school.renamed', entity: 'school' }, named(name))
}

const facts = (s: DataFileSession) =>
  s.read((db) => ({
    name: summarise(db).schoolName,
    history: db.all<{ action: string }>('SELECT action FROM audit_log').map((r) => r.action)
  }))

const nameOf = async (path: string): Promise<string> => {
  let name = ''
  await edit(path, (db) => (name = summarise(db).schoolName), `${path}.read`)
  return name
}

/** Read-only, following the version on disk, with nothing marked unsaved. */
function expectFollowing(s: DataFileSession, name: string, neverLogged: string): void {
  expect(s.state).toMatchObject({ mode: 'read_only', readOnly: { reason: 'lost_lock' } })
  expect(s.hasUnsavedChanges).toBe(false)
  expect(facts(s).name).toBe(name)
  expect(facts(s).history).not.toContain(neverLogged)
}

const refused = { ok: false, message: expect.stringMatching(/while this was happening/) }

describe('someone takes over editing part way through', () => {
  it('a restore is refused and changes nothing', async () => {
    const o = await opened()
    o.during('before restoring', o.takenOver)
    expect(await o.session.restoreBackup({ source: 'shared', name: BACKUP })).toEqual(refused)
    expectFollowing(o.session, 'SYNTHETIC Start', 'file.restored')
  })

  async function inConflict() {
    const o = await opened()
    rename(o.session, 'SYNTHETIC Mine')
    await edit(o.path, named('SYNTHETIC Theirs'))
    await o.session.flush()
    expect(o.session.state).toMatchObject({ conflict: { reason: 'changed_on_disk' } })
    return o
  }

  it('Keep my version is refused', async () => {
    const o = await inConflict()
    o.during('other version from', o.takenOver)
    expect(await o.session.resolveConflict('keep_mine')).toEqual(refused)
    expectFollowing(o.session, 'SYNTHETIC Theirs', 'conflict.kept_mine')
  })

  it('Keep the other version does not go back past what the other computer has saved since', async () => {
    const o = await inConflict()
    o.during('my unsaved changes', async () => {
      await edit(o.path, named('SYNTHETIC Later'))
      await o.takenOver()
    })
    expect(await o.session.resolveConflict('keep_theirs')).toEqual(refused)
    expectFollowing(o.session, 'SYNTHETIC Later', 'conflict.kept_mine')
    expect(o.session.state).toMatchObject({ conflict: null })
  })

  it('adding chosen changes is refused', async () => {
    const o = await inConflict()
    o.during('my unsaved changes', o.takenOver)
    expect(await o.session.mergeConflict([], () => undefined)).toEqual(refused)
    expectFollowing(o.session, 'SYNTHETIC Theirs', 'conflict.merged')
  })

  it('adding chosen changes is refused after the other version is loaded, too', async () => {
    const o = await inConflict()
    o.during('my unsaved changes', () => o.during('Locker data.lockers', o.takenOver, 'stat'))
    expect(await o.session.mergeConflict([], () => undefined)).toEqual(refused)
    expectFollowing(o.session, 'SYNTHETIC Theirs', 'conflict.merged')
  })

  for (const [choice, label, action] of [
    ['keep_current', 'copy Locker data-OFFICE-PC', 'copy.set_aside'],
    ['use_copy', 'replaced by', 'copy.used']
  ] as const)
    it(`sorting out a copy (${choice}) is refused, and the copy stays`, async () => {
      const o = await opened()
      o.during(label, o.takenOver)
      expect(await o.session.resolveCopy(COPY, choice)).toEqual(refused)
      expectFollowing(o.session, 'SYNTHETIC Start', action)
      expect(await nameOf(o.path)).toBe('SYNTHETIC Start')
      expect(existsSync(join(o.dir, COPY))).toBe(true)
    })
})

describe('a change made here part way through', () => {
  it('is not lost by an undo', async () => {
    const o = await opened()
    rename(o.session, 'SYNTHETIC One')
    const undo = o.session.undo()
    rename(o.session, 'SYNTHETIC Two')
    expect(await undo).toEqual(refused)
    expect(facts(o.session).name).toBe('SYNTHETIC Two')
    expect(await o.session.undo()).toEqual({ ok: true })
    expect(facts(o.session).name).toBe('SYNTHETIC One')
    expect(await o.session.undo()).toEqual({ ok: true })
    expect(facts(o.session).name).toBe('SYNTHETIC Start')
  })

  it('is not lost by using a copy, whichever moment it comes', async () => {
    const early = await opened()
    early.during('replaced by', () => rename(early.session, 'SYNTHETIC Meanwhile'))
    expect(await early.session.resolveCopy(COPY, 'use_copy')).toEqual(refused)
    expect(facts(early.session).name).toBe('SYNTHETIC Meanwhile')
    expect(await nameOf(early.path)).toBe('SYNTHETIC Start')

    // While the copy is being written over the file: the person is asked which to keep.
    const late = await opened()
    late.during('Locker data.lockers.tmp-', () => rename(late.session, 'SYNTHETIC Meanwhile'))
    expect(await late.session.resolveCopy(COPY, 'use_copy')).toEqual(refused)
    expect(facts(late.session).name).toBe('SYNTHETIC Meanwhile')
    expect(late.session.state).toMatchObject({ conflict: { reason: 'changed_on_disk' } })
  })
})

describe('this computer takes over editing part way through a check', () => {
  it('the check does not replace changes made since', async () => {
    const o = await opened()
    await o.takenOver()
    for (let i = 0; i < 2; i++) {
      o.clock.t += 11 * 60_000
      await o.session.tick()
    }
    expect(o.session.state).toMatchObject({ readOnly: { canTakeOver: true } })
    await edit(o.path, named('SYNTHETIC From Hannah'))
    o.during(
      'Locker data.lockers',
      async () => {
        expect(await o.session.takeOver()).toEqual({ ok: true })
        rename(o.session, 'SYNTHETIC After Takeover')
      },
      'readFile'
    )
    await o.session.tick()
    expect(o.session.state).toMatchObject({ mode: 'edit', readOnly: null, dirty: true })
    expect(facts(o.session).name).toBe('SYNTHETIC After Takeover')
  })
})

describe('opening a backup in place of the school’s file', () => {
  it('is refused when someone starts editing that file part way through', async () => {
    const o = await opened()
    await o.session.close()
    o.during('set aside when a backup was restored', o.hannahLock)
    expect(
      await restoreBackupFile(o.fs, join(sharedBackupDir(o.path), BACKUP), o.path, {
        now: () => new Date(o.clock.t),
        randomSuffix: suffix,
        sessionId: 'restoring'
      })
    ).toEqual({ ok: false, message: expect.stringMatching(/Hannah on OFFICE-PC is editing/) })
    expect(await nameOf(o.path)).toBe('SYNTHETIC Start')
  })
})

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LockerDb } from '../../../src/main/db/db'
import { createNewDatabase } from '../../../src/main/db/newFile'
import { summarise } from '../../../src/main/db/summary'
import { BACKUP_FOLDER_NAME, sharedBackupDir } from '../../../src/main/file/backups'
import { nodeFs, type FsPort } from '../../../src/main/file/fsPort'
import { DataFileSession } from '../../../src/main/file/session'
import { tempDir } from './tmp'

let n = 0
const suffix = (): string => `r${++n}`

async function opened(fs: FsPort = nodeFs) {
  const dir = tempDir()
  const path = join(dir, 'Locker data.lockers')
  const db = await createNewDatabase(
    { operator: 'Setup', machine: 'SETUP-PC', now: () => new Date('2026-10-01T00:00:00Z') },
    { schoolName: 'SYNTHETIC High School', appVersion: '0.1.0' }
  )
  writeFileSync(path, db.export())
  db.close()
  const session = new DataFileSession({
    fs,
    appVersion: '0.1.0',
    operator: () => ({ operator: 'Dave', machine: 'DAVE-MAC' }),
    now: () => new Date('2026-10-06T09:12:00Z'),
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
  return { dir, path, session }
}

function rename(s: DataFileSession, name: string): void {
  s.write({ action: 'school.renamed', entity: 'school' }, (db) => {
    db.run('UPDATE school SET name = $n', { $n: name })
  })
}

function recordPrint(s: DataFileSession, id: string): void {
  s.write({ action: 'labels.printed', entity: 'print_job' }, (db) => {
    db.run(
      `INSERT INTO print_job (id, kind, printed_at, printed_by, machine, created_at, updated_at, updated_by)
       VALUES ($id, 'labels', 'x', 'Dave', 'DAVE-MAC', 'x', 'x', 'Dave')`,
      { $id: id }
    )
  })
}

const inMemory = (s: DataFileSession): string => s.read((db) => summarise(db).schoolName)

async function edit(path: string, fn: (db: LockerDb) => void, to = path): Promise<void> {
  const db = await LockerDb.fromBytes(new Uint8Array(readFileSync(path)))
  fn(db)
  writeFileSync(to, db.export())
  db.close()
}

async function onDisk(path: string): Promise<string> {
  let name = ''
  await edit(path, (db) => (name = summarise(db).schoolName), `${path}.read`)
  return name
}

const BACKUP = 'Locker data 2026-10-02 090000.lockers'

/** A backup beside the file, made from it and then changed by `fn`. */
async function placeBackup(path: string, fn: (db: LockerDb) => void): Promise<void> {
  await nodeFs.mkdirp(sharedBackupDir(path))
  await edit(path, fn, join(sharedBackupDir(path), BACKUP))
}

describe('a restore that cannot be finished', () => {
  it('changes nothing, and the next change saves with no false conflict', async () => {
    const { path, session } = await opened()
    // Two print records cannot both be carried into this backup.
    await placeBackup(path, (db) => {
      db.run("UPDATE school SET name = 'SYNTHETIC Old Backup'")
      db.run('CREATE UNIQUE INDEX synthetic_one_print ON print_job (kind)')
    })
    rename(session, 'SYNTHETIC Current')
    recordPrint(session, 'p1')
    recordPrint(session, 'p2')
    await session.flush()

    const result = await session
      .restoreBackup({ source: 'shared', name: BACKUP })
      .catch((error: unknown) => ({ ok: false, message: `threw ${String(error)}` }))
    expect(inMemory(session)).toBe('SYNTHETIC Current')
    expect(await onDisk(path)).toBe('SYNTHETIC Current')
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/not been changed/) })

    rename(session, 'SYNTHETIC Next Change')
    await session.flush()
    expect(session.state).toMatchObject({ conflict: null, dirty: false })
    expect(await onDisk(path)).toBe('SYNTHETIC Next Change')
  })

  it('a change saved by someone else during a restore is a conflict, never written over', async () => {
    let path = ''
    let armed = false
    const fs: FsPort = {
      ...nodeFs,
      writeNewFileDurable: async (p, data) => {
        await nodeFs.writeNewFileDurable(p, data)
        if (armed && p.includes('before restoring')) {
          armed = false
          await edit(path, (db) => db.run("UPDATE school SET name = 'SYNTHETIC From Elsewhere'"))
        }
      }
    }
    const o = await opened(fs)
    path = o.path
    await placeBackup(path, (db) => db.run("UPDATE school SET name = 'SYNTHETIC Old Backup'"))
    armed = true
    await o.session.restoreBackup({ source: 'shared', name: BACKUP })
    expect(await onDisk(path)).toBe('SYNTHETIC From Elsewhere')
    expect(o.session.state).toMatchObject({ conflict: { reason: 'changed_on_disk' } })
  })

  it('a change made here while the restore is being prepared is not lost', async () => {
    let session: DataFileSession | null = null
    const fs: FsPort = {
      ...nodeFs,
      writeNewFileDurable: async (p, data) => {
        await nodeFs.writeNewFileDurable(p, data)
        if (session && p.includes('before restoring')) {
          const s = session
          session = null
          rename(s, 'SYNTHETIC Made Meanwhile')
        }
      }
    }
    const o = await opened(fs)
    await placeBackup(o.path, (db) => db.run("UPDATE school SET name = 'SYNTHETIC Old Backup'"))
    session = o.session
    expect(await o.session.restoreBackup({ source: 'shared', name: BACKUP })).toMatchObject({
      ok: false,
      message: /changed while/
    })
    expect(inMemory(o.session)).toBe('SYNTHETIC Made Meanwhile')
  })
})

describe('Keep my version against a file from a newer version of the app', () => {
  it('is refused with the way forward, and the file on disk is left alone', async () => {
    const { dir, path, session } = await opened()
    rename(session, 'SYNTHETIC Mine')
    await edit(path, (db) => {
      db.run("UPDATE school SET name = 'SYNTHETIC Newer App'")
      db.userVersion = db.userVersion + 1
    })
    const before = readFileSync(path)
    await session.flush()
    expect(session.state).toMatchObject({ conflict: { reason: 'changed_on_disk' } })

    const refused = await session.resolveConflict('keep_mine')
    expect(refused).toEqual({ ok: false, message: expect.stringMatching(/newer version/) })
    expect(refused).toMatchObject({ message: expect.stringMatching(/Keep the other version/) })
    expect(refused).not.toMatchObject({ message: expect.stringMatching(/viewing only/) })
    expect(readFileSync(path).equals(before)).toBe(true)
    // The question is still there, with this computer's version still in memory.
    expect(session.state).toMatchObject({ conflict: { reason: 'changed_on_disk' } })
    expect(inMemory(session)).toBe('SYNTHETIC Mine')

    // The way forward works, and keeps this computer's version as a backup.
    expect(await session.resolveConflict('keep_theirs')).toEqual({ ok: true })
    expect(session.state).toMatchObject({ readOnly: { reason: 'newer_version' } })
    const kept = readdirSync(join(dir, BACKUP_FOLDER_NAME, 'Locker data'))
    expect(kept.some((f) => f.includes('my unsaved changes'))).toBe(true)
  })
})

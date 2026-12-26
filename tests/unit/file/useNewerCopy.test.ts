import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { LockerDb } from '../../../src/main/db/db'
import { createNewDatabase } from '../../../src/main/db/newFile'
import { nodeFs } from '../../../src/main/file/fsPort'
import { lockPathFor } from '../../../src/main/file/lockFile'
import { DataFileSession } from '../../../src/main/file/session'
import { tempDir } from './tmp'

const COPY = 'Locker data-OFFICE-PC.lockers'

// An older app may open a newer app's file, but never writes to it.
it('using a copy made by a newer version of the app leaves nothing written or unsaved', async () => {
  const dir = tempDir()
  const path = join(dir, 'Locker data.lockers')
  const now = (): Date => new Date('2026-10-06T09:12:00Z')
  const db = await createNewDatabase(
    { operator: 'Setup', machine: 'SETUP-PC', now },
    { schoolName: 'SYNTHETIC School', appVersion: '0.1.0' }
  )
  writeFileSync(path, db.export())
  db.userVersion = db.userVersion + 1
  const copyBytes = db.export()
  writeFileSync(join(dir, COPY), copyBytes)
  db.close()

  let n = 0
  const session = new DataFileSession({
    fs: nodeFs,
    appVersion: '0.1.0',
    operator: () => ({ operator: 'Dave', machine: 'DAVE-MAC' }),
    now,
    randomSuffix: () => `u${++n}`,
    localBackupRoot: join(dir, 'local'),
    sessionId: 'dave',
    pid: 1,
    env: { home: join(dir, 'home'), tmpDir: join(dir, 'not-tmp'), platform: 'darwin' },
    timers: {
      setTimeout: () => ({}) as ReturnType<typeof setTimeout>,
      clearTimeout: () => undefined
    }
  })
  await session.open(path)
  const history = (d: LockerDb): string[] =>
    d.all<{ action: string }>('SELECT action FROM audit_log').map((r) => r.action)
  expect(await session.resolveCopy(COPY, 'use_copy')).toEqual({ ok: true })

  expect(session.state).toMatchObject({
    mode: 'read_only',
    readOnly: { reason: 'newer_version' },
    dirty: false,
    conflict: null,
    conflictCopies: []
  })
  expect(session.hasUnsavedChanges).toBe(false)
  expect(session.read(history)).not.toContain('copy.used')
  expect(new Uint8Array(readFileSync(path))).toEqual(new Uint8Array(copyBytes))
  expect(existsSync(join(dir, COPY))).toBe(false)
  expect(existsSync(lockPathFor(path))).toBe(false)
})

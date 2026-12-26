import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decryptCode, readCodeKey } from '../../../src/main/codes/cipher'
import { LockerDb } from '../../../src/main/db/db'
import { LATEST_SCHEMA_VERSION } from '../../../src/main/db/migrate'
import { nodeFs } from '../../../src/main/file/fsPort'
import { lockPathFor } from '../../../src/main/file/lockFile'
import { DataFileSession, type SessionDeps } from '../../../src/main/file/session'
import { allocatedDemo } from '../fixtures'
import { faultyFs, type Fault } from './faultyFs'
import { tempDir } from './tmp'

// The log has to explain a school's problem to someone who was not there, without
// naming a student or showing a code (SPEC.md 8.1).

let n = 0
const suffix = (): string => `g${++n}`

interface Line {
  level: 'info' | 'warn'
  event: string
  detail: Record<string, unknown>
}

function editor(dir: string, name: string, faults: Fault[] = [], extra: Partial<SessionDeps> = {}) {
  const lines: Line[] = []
  const clock = { t: Date.parse('2026-10-06T09:12:00Z') }
  const add =
    (level: Line['level']) =>
    (event: string, detail: Record<string, unknown> = {}): void => {
      lines.push({ level, event, detail })
    }
  const session = new DataFileSession({
    fs: faults.length > 0 ? faultyFs(faults) : nodeFs,
    appVersion: '0.1.0',
    operator: () => ({ operator: name, machine: `${name}-PC` }),
    now: () => new Date(clock.t),
    randomSuffix: suffix,
    localBackupRoot: join(dir, `local-${name}`),
    sessionId: `${name}-${suffix()}`,
    pid: 1,
    env: { home: join(dir, 'home'), tmpDir: join(dir, 'not-tmp'), platform: 'darwin' },
    timers: {
      setTimeout: () => ({}) as ReturnType<typeof setTimeout>,
      clearTimeout: () => undefined
    },
    log: { info: add('info'), warn: add('warn') },
    ...extra
  })
  const line = (event: string): Record<string, unknown> | undefined =>
    lines.find((l) => l.event === event)?.detail
  return { session, lines, line, clock }
}

/** The SYNTHETIC demo school, allocated and with codes, plus everything the log must not hold. */
async function school(dir: string) {
  const { db } = await allocatedDemo()
  const path = join(dir, 'Locker data.lockers')
  const key = readCodeKey(db)
  const secret = new Set<string>()
  for (const s of db.all<Record<string, unknown>>('SELECT * FROM student'))
    for (const col of ['external_id', 'first_name', 'last_name', 'preferred_name'])
      if (typeof s[col] === 'string' && s[col] !== '') secret.add(s[col])
  const students = secret.size
  for (const l of db.all<{ code_cipher: Uint8Array | null }>('SELECT code_cipher FROM lock')) {
    const code = decryptCode(key, l.code_cipher)
    if (code) secret.add(code)
  }
  expect(students).toBeGreaterThan(100)
  expect(secret.size).toBeGreaterThan(students + 100)
  writeFileSync(path, db.export())
  db.close()
  return { path, secret }
}

function rename(s: DataFileSession, name: string): void {
  s.write({ action: 'school.renamed', entity: 'school' }, (db) => {
    db.run('UPDATE school SET name = $n', { $n: name })
  })
}

async function changeOnDisk(path: string): Promise<void> {
  const db = await LockerDb.fromBytes(new Uint8Array(readFileSync(path)))
  db.run("UPDATE school SET name = 'SYNTHETIC From Elsewhere'")
  writeFileSync(path, db.export())
  db.close()
}

function expectNothingSecret(text: string, secret: Set<string>): void {
  const words = new Set(text.split(/[^\p{L}\p{N}'’-]+/u))
  expect([...secret].filter((s) => (/\s/.test(s) ? text.includes(s) : words.has(s)))).toEqual([])
}

describe('what the log says about the data file', () => {
  it('names the step and error code of a failed save, once while it keeps failing', async () => {
    const dir = tempDir()
    const { path } = await school(dir)
    const e = editor(dir, 'Dave', [
      {
        method: 'writeNewFileDurable',
        match: (p) => p.startsWith(`${path}.tmp-`),
        code: 'ENOSPC',
        times: 3
      }
    ])
    await e.session.open(path)
    rename(e.session, 'SYNTHETIC One')
    for (let i = 0; i < 3; i++) await e.session.flush()
    expect(e.lines.filter((l) => l.event === 'save failed')).toEqual([
      {
        level: 'warn',
        event: 'save failed',
        detail: { step: 'write', code: 'ENOSPC', error: 'SaveFailedError' }
      }
    ])
    await e.session.flush()
    expect(e.line('saving works again')).toBeDefined()
  })

  it('says plainly when the disk is full or there is no permission', async () => {
    for (const [code, words] of [
      ['ENOSPC', /disk full/i],
      ['EACCES', /no permission/i],
      ['EPERM', /no permission/i],
      ['EIO', /could not be written/]
    ] as const) {
      const dir = tempDir()
      const { path } = await school(dir)
      const e = editor(dir, 'Dave', [
        { method: 'writeNewFileDurable', match: (p) => p.startsWith(`${path}.tmp-`), code }
      ])
      await e.session.open(path)
      rename(e.session, 'SYNTHETIC One')
      await e.session.flush()
      const st = e.session.state
      if (st.status !== 'open') throw new Error('expected an open file')
      expect(st.problems[0]?.message).toMatch(words)
      expect(st.problems[0]?.message).toMatch(/still in the app/)
    }
  })

  it('a file held at the last step still says another program is holding it', async () => {
    const dir = tempDir()
    const { path } = await school(dir)
    const e = editor(dir, 'Dave', [
      { method: 'rename', match: (p) => p.startsWith(`${path}.tmp-`), code: 'EPERM' }
    ])
    await e.session.open(path)
    rename(e.session, 'SYNTHETIC One')
    await e.session.flush()
    expect(e.session.state).toMatchObject({
      problems: [{ message: expect.stringMatching(/held by another program/) }]
    })
    expect(e.line('save failed')).toMatchObject({ step: 'rename', code: 'EPERM' })
  })

  it('records a conflict, and which backup place failed', async () => {
    const dir = tempDir()
    const { path } = await school(dir)
    const e = editor(dir, 'Dave', [
      { method: 'mkdirp', match: (p) => p.includes('Locker Manager backups'), code: 'EPERM' }
    ])
    await e.session.open(path)
    rename(e.session, 'SYNTHETIC One')
    await e.session.flush()
    expect(e.line('backup failed')).toEqual({ where: 'shared folder', code: 'EPERM' })
    await changeOnDisk(path)
    await e.session.tick()
    expect(e.line('conflict entered')).toEqual({ reason: 'changed_on_disk' })
  })

  it('records the edit lock being taken, refused, lost and taken over', async () => {
    const dir = tempDir()
    const { path } = await school(dir)
    const dave = editor(dir, 'Dave')
    await dave.session.open(path)
    expect(dave.line('edit lock acquired')).toBeDefined()
    const hannah = editor(dir, 'Hannah')
    await hannah.session.open(path)
    expect(hannah.line('edit lock not available')).toEqual({ result: 'held' })
    for (let i = 0; i < 2; i++) {
      hannah.clock.t += 11 * 60_000
      await hannah.session.tick()
    }
    expect(await hannah.session.takeOver()).toEqual({ ok: true })
    expect(hannah.line('edit lock taken over')).toBeDefined()
    await dave.session.tick()
    expect(dave.line('edit lock lost')).toEqual({ unsaved: false })
  })

  it('records an edit lock that cannot be written', async () => {
    const dir = tempDir()
    const { path } = await school(dir)
    const e = editor(dir, 'Dave', [
      { method: 'rename', match: (p) => p.startsWith(`${lockPathFor(path)}.tmp-`), code: 'EACCES' }
    ])
    await e.session.open(path)
    expect(e.line('edit lock failed')).toMatchObject({ code: 'EACCES' })
  })

  it('records a file brought up to date, from and to which version', async () => {
    const dir = tempDir()
    const path = join(dir, 'Old.lockers')
    writeFileSync(path, readFileSync(join(__dirname, '../../fixtures/schema/v2-SYNTHETIC.lockers')))
    const e = editor(dir, 'Dave')
    expect(await e.session.open(path)).toEqual({ ok: true })
    expect(e.line('file migrated')).toEqual({ from: 2, to: LATEST_SCHEMA_VERSION })
  })

  it('a log that cannot be written never stops a save', async () => {
    const dir = tempDir()
    const { path } = await school(dir)
    const broken = (): void => {
      throw new Error('no log')
    }
    const e = editor(dir, 'Dave', [], { log: { info: broken, warn: broken } })
    expect(await e.session.open(path)).toEqual({ ok: true })
    rename(e.session, 'SYNTHETIC One')
    expect(await e.session.close()).toBeNull()
  })

  it('never holds a student’s name, a student ID or a code', async () => {
    const dir = tempDir()
    const { path, secret } = await school(dir)
    const some = [...secret]
    // Every kind of trouble at once, with students' details in the errors themselves.
    const nasty = (): never => {
      throw Object.assign(new Error(`cannot move ${some.join(' ')}`), { code: some[0] })
    }
    let bad = false
    const fs = faultyFs()
    const e = editor(dir, 'Dave', [], {
      fs: {
        ...fs,
        writeNewFileDurable: async (p, d) => (bad ? nasty() : fs.writeNewFileDurable(p, d))
      }
    })
    await e.session.open(path)
    const student = e.session.read((db) => db.get<{ id: string }>('SELECT id FROM student'))
    e.session.write(
      { action: 'student.updated', entity: 'student', before: some, after: some },
      (db) =>
        db.run('UPDATE student SET updated_by = $n WHERE id = $i', { $n: 'x', $i: student!.id })
    )
    bad = true
    await e.session.flush()
    await e.session.tick()
    await e.session.keepUnsavedChanges()
    bad = false
    await changeOnDisk(path)
    await e.session.flush()
    unlinkSync(lockPathFor(path))
    const hannah = editor(dir, 'Hannah')
    await hannah.session.open(path)
    bad = true
    await e.session.tick()
    await e.session.close()
    expect(e.lines.map((l) => l.event)).toEqual(
      expect.arrayContaining([
        'save failed',
        'backup failed',
        'conflict entered',
        'edit lock lost',
        'edit lock could not be refreshed'
      ])
    )
    expectNothingSecret(JSON.stringify([...e.lines, ...hannah.lines]), secret)
  })
})

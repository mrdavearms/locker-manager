import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { LockerDb } from '../../src/main/db/db'
import { nodeFs } from '../../src/main/file/fsPort'
import { DataFileSession } from '../../src/main/file/session'
import { exportWorkbook } from '../../src/main/portable/workbook'
import { listLockers } from '../../src/main/repos/locations'
import { listStudents } from '../../src/main/repos/students'
import { testContext } from '../unit/helpers'
import { allocate, unallocatedSchool } from './syntheticSchool'

// A measuring tool, not a test of speed: there are no pass or fail thresholds.
// `npm run perf` writes perf-out/<label>.json; PERF_LABEL names the file.

const SIZES = [228, 2000, 3000]
const RUNS = 5
const label = process.env['PERF_LABEL'] || 'current'
if (!/^[\w.-]+$/.test(label)) throw new Error('PERF_LABEL may hold letters, numbers, . _ and -')

interface Measure {
  median: number
  runs: number[]
}

const results: Record<string, unknown> = {}

const round = (ms: number): number => Math.round(ms * 10) / 10

/** Times `fn` RUNS times. `before` and `after` run each time but are not timed. */
async function measure<T>(
  fn: (input: T) => unknown,
  before: () => T | Promise<T>,
  after: (input: T) => unknown = () => undefined
): Promise<Measure> {
  const runs: number[] = []
  for (let i = 0; i < RUNS; i++) {
    const input = await before()
    const start = performance.now()
    await fn(input)
    runs.push(round(performance.now() - start))
    await after(input)
  }
  const sorted = [...runs].sort((a, b) => a - b)
  return { median: sorted[Math.floor(RUNS / 2)]!, runs }
}

const nothing = (): void => undefined

function newSession(root: string): DataFileSession {
  return new DataFileSession({
    fs: nodeFs,
    appVersion: pkg.version,
    operator: () => ({ operator: 'Speed Test', machine: 'SYNTHETIC-PC' }),
    now: () => new Date(),
    randomSuffix: () => Math.random().toString(36).slice(2, 8),
    localBackupRoot: join(root, 'local-backups'),
    sessionId: 'speed-test',
    pid: process.pid,
    env: { home: join(root, 'home'), tmpDir: join(root, 'not-tmp'), platform: process.platform },
    // As in the app, every change builds the state the window is told about.
    onChange: () => undefined,
    // No background saves or lock refreshes in the middle of a timing.
    timers: {
      setTimeout: () => 0 as unknown as ReturnType<typeof setTimeout>,
      clearTimeout: () => undefined
    }
  })
}

afterAll(() => {
  const dir = resolve('perf-out')
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, `${label}.json`),
    JSON.stringify(
      {
        label,
        at: new Date().toISOString(),
        data: 'SYNTHETIC',
        unit: 'milliseconds, median of 5 runs',
        machine: { node: process.version, platform: process.platform, cpu: cpus()[0]?.model },
        sizes: results
      },
      null,
      2
    ) + '\n'
  )
})

describe('speed baseline', () => {
  for (const size of SIZES) {
    it(`${size} SYNTHETIC students`, async () => {
      const root = mkdtempSync(join(tmpdir(), 'lockers-perf-'))
      try {
        const ctx = testContext()
        const empty = await unallocatedSchool(size, ctx, pkg.version)

        // Drafting the whole school, then giving out the lockers and codes.
        let assigned = 0
        const allocation = await measure(
          (db: LockerDb) => {
            assigned = allocate(db, ctx)
          },
          () => LockerDb.fromBytes(empty),
          (db) => db.close()
        )

        // Everything else is measured on the allocated school, as used all year.
        const db = await LockerDb.fromBytes(empty)
        allocate(db, ctx)
        const bytes = db.export()
        const path = join(root, 'Speed SYNTHETIC.lockers')
        writeFileSync(path, bytes)

        const studentsList = await measure(() => listStudents(db, { filter: 'current' }), nothing)
        const lockersList = await measure(() => listLockers(db), nothing)
        const wholeExport = await measure(
          () =>
            exportWorkbook(db, {
              operator: 'Speed Test',
              appVersion: pkg.version,
              includeCodes: true,
              now: new Date()
            }),
          nothing
        )
        const counts = {
          students: listStudents(db, { filter: 'current' }).length,
          lockers: listLockers(db).length,
          assigned,
          fileBytes: bytes.byteLength
        }
        db.close()

        const session = newSession(root)
        const open = await measure(
          async () => expect(await session.open(path)).toEqual({ ok: true }),
          nothing,
          () => session.close()
        )

        expect(await session.open(path)).toEqual({ ok: true })
        let change = 0
        const write = (): void => {
          session.write({ action: 'school.renamed', entity: 'school' }, (d) => {
            d.run('UPDATE school SET name = $n', { $n: `SYNTHETIC Speed School ${change++}` })
          })
        }
        const oneWrite = await measure(write, nothing)
        expect(await session.flush()).toBe(true)
        const save = await measure(async () => {
          await session.flush()
          expect(session.hasUnsavedChanges).toBe(false)
        }, write)
        await session.close()

        results[String(size)] = {
          ...counts,
          measures: {
            open,
            oneWrite,
            save,
            studentsList,
            lockersList,
            allocation,
            export: wholeExport
          }
        }
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    })
  }
})

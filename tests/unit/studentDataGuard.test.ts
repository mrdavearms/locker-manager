import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tempDir } from './file/tmp'

// The guard every commit runs (scripts/check-no-student-data.mjs), tried on a throwaway
// repository so no such file is ever staged in this one. Every file is SYNTHETIC.

const SCRIPT = resolve('scripts/check-no-student-data.mjs')
// Not the repository this test runs in, even when a git hook started the tests.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))

function guard(path: string, args: string[]): { status: number | null; stderr: string } {
  const repo = tempDir()
  execFileSync('git', ['init', '-q'], { cwd: repo, env })
  mkdirSync(dirname(join(repo, path)), { recursive: true })
  writeFileSync(join(repo, path), 'nothing here says what it is')
  execFileSync('git', ['add', '-f', '--', path], { cwd: repo, env })
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: repo, env, encoding: 'utf8' })
  return { status: r.status, stderr: r.stderr }
}

const NEW_TYPES = ['tsv', 'xlsm', 'docx', 'db', 'sqlite', 'zip']
const OLD_TYPES = ['lockers', 'lockers.gz', 'lockersettings', 'pdf', 'csv', 'xlsx', 'xls', 'ods']

describe('the student-data guard', () => {
  it.each([...NEW_TYPES, ...OLD_TYPES, 'XLSM'])(
    'refuses a .%s file outside the allowed folders, staged or tracked',
    (ext) => {
      for (const args of [['--staged'], []]) {
        // SYNTHETIC in the name does not excuse the wrong folder.
        const r = guard(`docs/x-SYNTHETIC.${ext}`, args)
        expect(r.stderr).toMatch(/data files may live only under/)
        expect(r.status).toBe(1)
      }
    }
  )

  it.each(NEW_TYPES)('in the fixtures folder, a .%s file needs SYNTHETIC in its name', (ext) => {
    expect(guard(`tests/fixtures/x.${ext}`, ['--staged']).stderr).toMatch(/no SYNTHETIC marker/)
    expect(guard(`tests/fixtures/x-SYNTHETIC.${ext}`, ['--staged']).status).toBe(0)
  })

  // Git quotes such names unless asked not to, and a quoted name ends in a quote mark.
  it.each(['docs/Zoë-SYNTHETIC.csv', 'docs/Zoë-SYNTHETIC.docx', 'docs/Zoë.pem'])(
    'refuses %s, a name with an accent, staged or tracked',
    (path) => {
      for (const args of [['--staged'], []]) expect(guard(path, args).status).toBe(1)
    }
  )

  it('lets ordinary source files through', () => {
    expect(guard('src/zip.ts', ['--staged']).status).toBe(0)
  })
})

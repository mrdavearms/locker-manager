import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  checksStale,
  noteCheckFailed,
  noteCheckOk,
  readCheckRecord
} from '../../../src/main/update/lastCheck'
import { tempDir } from '../file/tmp'

const day = 24 * 60 * 60 * 1000

describe('update check record', () => {
  it('starts counting from the first start, and remembers it', () => {
    const dir = tempDir()
    const first = new Date('2026-12-01T00:00:00Z')
    expect(readCheckRecord(dir, first)).toEqual({ since: first.toISOString() })
    // A later start without a good check keeps the first date.
    expect(readCheckRecord(dir, new Date('2026-12-20T00:00:00Z'))).toEqual({
      since: first.toISOString()
    })
  })

  it('keeps the first failure, and a good check clears it', () => {
    const dir = tempDir()
    const first = readCheckRecord(dir, new Date('2026-11-01T00:00:00Z'))
    const failed = noteCheckFailed(dir, first, new Date('2026-11-02T00:00:00Z'))
    // A second failure keeps the first date and adds to the count.
    noteCheckFailed(dir, failed, new Date('2026-11-09T00:00:00Z'))
    expect(readCheckRecord(dir, new Date('2026-11-10T00:00:00Z'))).toEqual({
      since: '2026-11-01T00:00:00.000Z',
      failingSince: '2026-11-02T00:00:00.000Z',
      failures: 2
    })
    const ok = new Date('2026-12-05T00:00:00Z')
    noteCheckOk(dir, ok)
    expect(readCheckRecord(dir, new Date('2026-12-07T00:00:00Z'))).toEqual({
      since: ok.toISOString()
    })
  })

  it('starts again from now when the record is damaged', () => {
    const dir = tempDir()
    const now = new Date('2026-12-07T00:00:00Z')
    writeFileSync(join(dir, 'update-check.json'), '{ not json')
    expect(readCheckRecord(dir, now)).toEqual({ since: now.toISOString() })
    writeFileSync(join(dir, 'update-check.json'), '{"since":"yesterday-ish"}')
    expect(readCheckRecord(dir, now)).toEqual({ since: now.toISOString() })
    writeFileSync(join(dir, 'update-check.json'), 'null')
    expect(readCheckRecord(dir, now)).toEqual({ since: now.toISOString() })
  })

  it('drops a damaged failure date but keeps the good one', () => {
    const dir = tempDir()
    writeFileSync(
      join(dir, 'update-check.json'),
      '{"since":"2026-11-01T00:00:00.000Z","failingSince":42}'
    )
    expect(readCheckRecord(dir, new Date('2026-12-07T00:00:00Z'))).toEqual({
      since: '2026-11-01T00:00:00.000Z'
    })
  })

  it('treats a date in the future (clock put back) as now', () => {
    const dir = tempDir()
    const now = new Date('2026-12-07T00:00:00Z')
    writeFileSync(
      join(dir, 'update-check.json'),
      '{"since":"2027-06-01T00:00:00.000Z","failingSince":"2027-06-02T00:00:00.000Z"}'
    )
    expect(readCheckRecord(dir, now)).toEqual({
      since: now.toISOString(),
      failingSince: now.toISOString(),
      failures: 1
    })
  })

  it('never throws when the folder cannot be written', () => {
    const missing = join(tempDir(), 'missing', 'deeper')
    const now = new Date()
    expect(() => noteCheckOk(missing, now)).not.toThrow()
    expect(() => readCheckRecord(missing, now)).not.toThrow()
    expect(() => noteCheckFailed(missing, { since: now.toISOString() }, now)).not.toThrow()
  })

  it('is stale after 30 days and 5 failures, not before, and never without failures', () => {
    const failingSince = '2026-11-01T00:00:00.000Z'
    const from = Date.parse(failingSince)
    const record = { since: '2026-09-01T00:00:00.000Z', failingSince, failures: 5 }
    expect(checksStale(record, new Date(from + 29 * day))).toBe(false)
    expect(checksStale(record, new Date(from + 30 * day))).toBe(true)
    // Two failed checks either side of the summer holidays are not enough.
    expect(checksStale({ ...record, failures: 4 }, new Date(from + 60 * day))).toBe(false)
    expect(checksStale({ since: '2025-01-01T00:00:00.000Z' }, new Date(from))).toBe(false)
  })

  it('reads a damaged failure count as one failure', () => {
    const dir = tempDir()
    writeFileSync(
      join(dir, 'update-check.json'),
      '{"since":"2026-11-01T00:00:00.000Z","failingSince":"2026-11-02T00:00:00.000Z","failures":-3}'
    )
    expect(readCheckRecord(dir, new Date('2026-12-07T00:00:00Z')).failures).toBe(1)
  })
})

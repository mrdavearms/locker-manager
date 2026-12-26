import { describe, expect, it } from 'vitest'
import type { ReportRequest } from '../../src/shared/reports'
import { spareCodeCount } from '../../src/main/repos/codes'
import { codeKey, encryptCode } from '../../src/main/codes/cipher'
import { archiveLocker } from '../../src/main/repos/locations'
import { buildReport, recordReportCodes, reportHasCodes } from '../../src/main/reports/build'
import { allocatedDemo } from './fixtures'

// A lock taken off a removed locker keeps its code. That code is still a code: it
// needs edit mode and the PIN, and it is written in the reveal log. SYNTHETIC data.

const checklist = (includeCodes: boolean): ReportRequest => ({
  id: 'reset_checklist',
  group: null,
  since: null,
  includeCodes
})

async function withLooseLock() {
  const { db, ctx } = await allocatedDemo()
  const spare = db.get<{ id: string }>(
    `SELECT l.id FROM locker l JOIN lock k ON k.locker_id = l.id
      WHERE l.archived_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM assignment a WHERE a.locker_id = l.id AND a.status = 'current') LIMIT 1`
  )!
  db.run(
    "UPDATE lock SET code_cipher = $c, code_status = 'awaiting_physical_reset' WHERE locker_id = $l",
    { $c: encryptCode(codeKey(db), '4826'), $l: spare.id }
  )
  const sparesBefore = spareCodeCount(db)
  archiveLocker(db, ctx, spare.id)
  return { db, ctx, sparesBefore }
}

describe('the code of a lock with no locker', () => {
  it('counts as a code on the reset checklist', async () => {
    const { db } = await withLooseLock()
    const r = buildReport(db, checklist(true))
    expect(r.sections[0]!.rows.map((x) => x.code)).toEqual(['4826'])
    expect(reportHasCodes(r)).toBe(true)
    expect(r.confidential).toBe(true)
    expect(reportHasCodes(buildReport(db, checklist(false)))).toBe(false)
  })
  it('is written in the reveal log when the checklist is printed', async () => {
    const { db, ctx } = await withLooseLock()
    const count = () => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM code_reveal_log')!.n
    const before = count()
    recordReportCodes(db, ctx, buildReport(db, checklist(true)), 'report')
    expect(count()).toBe(before + 1)
  })
  it('is counted when the whole file is exported', async () => {
    const { db, sparesBefore } = await withLooseLock()
    expect(spareCodeCount(db)).toBe(sparesBefore + 1)
  })
})

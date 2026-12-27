import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import type { LockerDb } from '../../../src/main/db/db'
import { createNewDatabase } from '../../../src/main/db/newFile'
import { parseFile } from '../../../src/main/import/parse'
import { loadImport } from '../../../src/main/import/session'
import { setSetting } from '../../../src/main/repos/settings'
import { createStudent } from '../../../src/main/repos/students'
import { studentHandlers } from '../../../src/main/rpc/studentHandlers'
import type { FilePreview, FileSettings, ImportOptions } from '../../../src/shared/importTypes'
import { testContext } from '../helpers'

// An import reads at most 20,000 rows of a sheet. When there were more, the import must
// say so, and must not call the students it never saw possible leavers. All SYNTHETIC.

const LIMIT = 20_000
const HEADER = ['Student ID', 'First name', 'Last name', 'Year level']
const enc = (s: string): Uint8Array => new TextEncoder().encode(s)

/** A list of this many rows, counting the heading row. */
function list(rows: number): string[][] {
  return [
    HEADER,
    ...Array.from({ length: rows - 1 }, (_, i) => [`SYN${i + 1}`, 'Alex', 'Lee', '7'])
  ]
}
const csv = (rows: string[][]): Uint8Array => enc(rows.map((r) => r.join(',')).join('\r\n'))

async function xlsx(rows: string[][]): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('SYNTHETIC').addRows(rows)
  return new Uint8Array(await wb.xlsx.writeBuffer())
}
function sheetJs(rows: string[][], bookType: 'biff8' | 'ods'): Uint8Array {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'SYNTHETIC')
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType }) as ArrayBuffer)
}

const FORMATS: [string, (rows: string[][]) => Uint8Array | Promise<Uint8Array>][] = [
  ['csv', csv],
  ['xlsx', xlsx],
  ['xls', (r) => sheetJs(r, 'biff8')],
  ['ods', (r) => sheetJs(r, 'ods')]
]

describe('a list longer than an import can read', () => {
  it.each(FORMATS)(
    '%s: 20,001 rows is marked as cut off, exactly 20,000 is not',
    async (ext, make) => {
      const over = (await parseFile(`SYNTHETIC.${ext}`, await make(list(LIMIT + 1)))).sheets[0]!
      expect(over.rows).toHaveLength(LIMIT)
      expect(over.truncated).toBe(true)
      const exact = (await parseFile(`SYNTHETIC.${ext}`, await make(list(LIMIT)))).sheets[0]!
      expect(exact.rows).toHaveLength(LIMIT)
      expect(exact.rows.at(-1)![0]).toBe(`SYN${LIMIT - 1}`)
      expect(exact.truncated).toBe(false)
    },
    60_000
  )

  it('blank rows after the limit are not cut-off students, but students after blank rows are', async () => {
    const text = new TextDecoder().decode(csv(list(LIMIT)))
    const tail = async (t: string) =>
      (await parseFile('SYNTHETIC.csv', enc(text + t))).sheets[0]!.truncated
    expect(await tail('\r\n')).toBe(false)
    expect(await tail('\r\n\r\n,,,\r\n   \r\n')).toBe(false)
    expect(await tail('\r\n\r\n,,,\r\nSYN99999,Sam,Ng,7')).toBe(true)

    const gap: string[][] = [...list(LIMIT), [], ['', '']]
    expect((await parseFile('SYNTHETIC.xlsx', await xlsx(gap))).sheets[0]!.truncated).toBe(false)
    gap.push(['SYN99999', 'Sam', 'Ng', '7'])
    expect((await parseFile('SYNTHETIC.xlsx', await xlsx(gap))).sheets[0]!.truncated).toBe(true)
  }, 60_000)
})

// Many student systems call an HTML table or tab-separated text ".xls". SheetJS does not
// say when it stopped early in those, so the import has to look for itself.
const html = (rows: string[][]): Uint8Array =>
  enc(
    `<html><body><table>${rows
      .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
      .join('')}</table></body></html>`
  )
const tabbed = (rows: string[][]): Uint8Array =>
  enc(rows.map((r) => `${r.join('\t')}\r\n`).join(''))

describe('a file that is not really the type its name says', () => {
  it.each([
    ['an HTML table named .xls', 'xls', html],
    ['tab-separated text named .xls', 'xls', tabbed],
    ['an HTML table named .xlsx', 'xlsx', html]
  ])(
    '%s: 20,001 rows is marked as cut off, exactly 20,000 is not',
    async (_what, ext, make) => {
      const over = (await parseFile(`SYNTHETIC.${ext}`, make(list(LIMIT + 1)))).sheets[0]!
      expect(over.rows).toHaveLength(LIMIT)
      expect(over.rows.at(-1)![0]).toBe(`SYN${LIMIT - 1}`)
      expect(over.truncated).toBe(true)
      const exact = (await parseFile(`SYNTHETIC.${ext}`, make(list(LIMIT)))).sheets[0]!
      expect(exact.rows).toHaveLength(LIMIT)
      expect(exact.truncated).toBe(false)
    },
    60_000
  )

  it('a table that starts lower down the sheet still stops at row 20,000', async () => {
    const bytes = sheetJs([[], [], [], [], [], ...list(LIMIT)], 'biff8')
    const sheet = (await parseFile('SYNTHETIC.xls', bytes)).sheets[0]!
    expect(sheet.truncated).toBe(true)
    // The headings are on row 6, so row 20,000 holds student 19,994.
    expect(sheet.rows).toHaveLength(LIMIT)
    expect(sheet.rows.at(-1)![0]).toBe('SYN19994')
  }, 60_000)
})

describe('a pasted table', () => {
  it('goes through the same reader as a file, with the same limits', async () => {
    const seen: string[] = []
    const { previews } = await loadImport(
      [{ name: 'SYNTHETIC.csv', bytes: csv(list(3)) }],
      `Student ID\tFirst name\tLast name\nSYN1\tZoë\tO’Brien`,
      {},
      (name, bytes) => {
        seen.push(name)
        return parseFile(name, bytes)
      }
    )
    expect(seen).toEqual(['SYNTHETIC.csv', 'Pasted table'])
    expect(previews[1]).toMatchObject({ fileName: 'Pasted table', encoding: 'utf-8' })
    expect(previews[1]!.sheets[0]!.rows[1]).toEqual(['SYN1', 'Zoë', 'O’Brien'])
  })

  it('says when it was cut off', async () => {
    const pasted = new TextDecoder().decode(csv(list(LIMIT + 1)))
    const { previews } = await loadImport([], pasted, {})
    expect(previews[0]!.sheets[0]).toMatchObject({ rowCount: LIMIT, truncated: true })
  })
})

const WHOLE: ImportOptions = { particles: 'lower', groupMap: {}, wholeSchool: true }
const settingsOf = (p: FilePreview): FileSettings => ({
  sheetIndex: p.sheetIndex,
  headerRow: p.headerRow,
  mapping: p.mapping,
  yearSource: 'column',
  fixedYear: null
})

/** A SYNTHETIC school whose one student is not in the list, and whose saved option is off. */
async function school() {
  const ctx = testContext()
  const db: LockerDb = await createNewDatabase(ctx, {
    schoolName: 'SYNTHETIC College',
    appVersion: '0.0.0'
  })
  const id = createStudent(db, ctx, {
    externalId: 'SYN-ABSENT',
    firstName: 'Robin',
    lastName: 'Hall',
    preferredName: null,
    yearLevel: '7',
    groupCode: null
  })
  setSetting(db, ctx, 'import.options', { particles: 'capital', wholeSchool: false })
  const missing = () =>
    db.get<{ d: string | null }>('SELECT not_in_import_since AS d FROM student WHERE id = $id', {
      $id: id
    })!.d
  const savedOptions = () =>
    JSON.parse(
      db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'import.options'")!.value
    ) as unknown
  return { db, ctx, id, missing, savedOptions }
}

function handler<K extends 'import.analyse' | 'import.apply'>(key: K) {
  const h = studentHandlers[key]
  if (h.kind === 'pure') throw new Error('expected a handler that uses the file')
  return h.run as (...args: unknown[]) => never
}

describe('possible leavers when the list was cut off', () => {
  it('lists none, ignores any the window sends, and keeps the saved whole-school choice', async () => {
    const { db, ctx, id, missing, savedOptions } = await school()
    const load = () =>
      loadImport([{ name: 'SYNTHETIC.csv', bytes: csv(list(LIMIT + 1)) }], null, {})
    const { importId, previews } = await load()
    const files = previews.map(settingsOf)
    const analysis = handler('import.analyse')(db, { importId, files, options: WHOLE })
    expect(analysis).toMatchObject({ leavers: [] })
    const result = handler('import.apply')(db, ctx, {
      importId,
      files,
      options: WHOLE,
      selections: { add: ['SYN1'], update: [], markMissing: [id] },
      profile: 'SYNTHETIC'
    })
    expect(result).toMatchObject({ added: 1, markedMissing: 0 })
    expect(missing()).toBeNull()
    expect(savedOptions()).toEqual({ particles: 'lower', wholeSchool: false })

    // Leaving the file out of the settings does not hide that it was cut off.
    const again = await load()
    const none = handler('import.analyse')(db, {
      importId: again.importId,
      files: [],
      options: WHOLE
    })
    expect(none).toMatchObject({ leavers: [] })
  }, 60_000)

  it('still lists and marks them, and saves the choice, when every row was read', async () => {
    const { db, ctx, id, missing, savedOptions } = await school()
    const { importId, previews } = await loadImport(
      [{ name: 'SYNTHETIC.csv', bytes: csv(list(5)) }],
      null,
      {}
    )
    const files = previews.map(settingsOf)
    const analysis = handler('import.analyse')(db, { importId, files, options: WHOLE })
    expect(analysis).toMatchObject({ leavers: [{ studentId: id }] })
    handler('import.apply')(db, ctx, {
      importId,
      files,
      options: WHOLE,
      selections: { add: [], update: [], markMissing: [id] },
      profile: 'SYNTHETIC'
    })
    expect(missing()).not.toBeNull()
    expect(savedOptions()).toEqual({ particles: 'lower', wholeSchool: true })
  })
})

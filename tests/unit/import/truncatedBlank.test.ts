import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { afterAll, describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseFile } from '../../../src/main/import/parse'
import { parseInWorker } from '../../../src/main/import/parseInWorker'

// When the first row past the limit is blank, the rest of the file has to be looked at:
// it may hold more students, or only formatting. Every file here is SYNTHETIC.

const LIMIT = 20_000
const enc = (s: string): Uint8Array => new TextEncoder().encode(s)
const cutOff = async (name: string, bytes: Uint8Array): Promise<boolean> =>
  (await parseFile(name, bytes)).sheets[0]!.truncated

const work = mkdtempSync(join(tmpdir(), 'lm-parse-partial-'))
afterAll(() => rmSync(work, { recursive: true, force: true }))

/** A list of `used` rows, then `blank` rows, then `after` more students. */
function list(used: number, blank: number, after: number): string[][] {
  const student = (i: number): string[] => [`SYN${i}`, 'Alex']
  return [
    ['Student ID', 'First name'],
    ...Array.from({ length: used - 1 }, (_, i) => student(i + 1)),
    ...Array.from({ length: blank }, () => ['', '']),
    ...Array.from({ length: after }, (_, i) => student(90_000 + i))
  ]
}
const html = (rows: string[][]): Uint8Array =>
  enc(
    `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`
  )
const tabbed = (rows: string[][]): Uint8Array =>
  enc(rows.map((r) => `${r.join('\t')}\r\n`).join(''))

function xls(cells: Record<string, string>, ref: string): Uint8Array {
  const ws: XLSX.WorkSheet = { '!ref': ref }
  for (const [at, v] of Object.entries(cells)) ws[at] = { t: 's', v }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'SYNTHETIC')
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'biff8' }) as ArrayBuffer)
}
const TWO_ROWS = { A1: 'Student ID', B1: 'First name', A2: 'SYN1', B2: 'Alex' }

describe('blank rows at the limit', () => {
  it.each([
    ['an HTML table', html],
    ['tab-separated text', tabbed]
  ])(
    '%s named .xls: students after the blank rows are noticed',
    async (_what, make) => {
      expect(await cutOff('SYNTHETIC.xls', make(list(LIMIT, 1, 2)))).toBe(true)
      expect(await cutOff('SYNTHETIC.xls', make(list(LIMIT - 5, 10, 2)))).toBe(true)
      expect(await cutOff('SYNTHETIC.xls', make(list(LIMIT, 3, 0)))).toBe(false)
    },
    60_000
  )

  it('a short .xls with blank cells or a big declared size past the limit is not cut off', async () => {
    expect(await cutOff('SYNTHETIC.xls', xls({ ...TWO_ROWS, A30001: '' }, 'A1:B30001'))).toBe(false)
    expect(await cutOff('SYNTHETIC.xls', xls({ ...TWO_ROWS, A30001: '  ' }, 'A1:B30001'))).toBe(
      false
    )
    expect(await cutOff('SYNTHETIC.xls', xls(TWO_ROWS, 'A1:B65536'))).toBe(false)
    expect(await cutOff('SYNTHETIC.xls', xls({ ...TWO_ROWS, A30001: 'SYN2' }, 'A1:B30001'))).toBe(
      true
    )
  })

  it.each([
    ['a formula with no value', '<f>A9</f>', 'A1:B30010', false],
    ['a formula with a value', '<f>1+1</f><v>2</v>', 'A1:B30010', true],
    ['a formula with a value past the declared size', '<f>1+1</f><v>2</v>', 'A1:B2', true]
  ])(
    'an .xlsx only the second reader can open, with an empty merge and %s',
    async (_what, cell, size, expected) => {
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet('SYNTHETIC')
      ws.addRow(['Student ID', 'First name'])
      ws.addRow(['SYN1', 'Alex'])
      const zip = await JSZip.loadAsync(await wb.xlsx.writeBuffer())
      const path = 'xl/worksheets/sheet1.xml'
      const merge = '<mergeCell ref="A30005:B30005"/>'
      const xml = (await zip.file(path)!.async('string'))
        .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="${size}"/>`)
        // The same merge twice is what ExcelJS refuses.
        .replace(
          '</sheetData>',
          `<row r="30010"><c r="A30010">${cell}</c></row></sheetData><mergeCells count="2">${merge}${merge}</mergeCells>`
        )
      zip.file(path, xml)
      const bytes = await zip.generateAsync({ type: 'uint8array' })
      await expect(
        new ExcelJS.Workbook().xlsx.load(bytes as unknown as ArrayBuffer)
      ).rejects.toThrow(/merge/i)
      const sheet = (await parseFile('SYNTHETIC.xlsx', bytes)).sheets[0]!
      expect(sheet.rows).toHaveLength(2)
      expect(sheet.truncated).toBe(expected)
    }
  )
})

describe('when the rest of the file cannot be looked at', () => {
  /** An .xlsx only SheetJS opens (the same merge twice), with `far` added below its 2 rows. */
  async function fallbackXlsx(far: string): Promise<Uint8Array> {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('SYNTHETIC')
    ws.addRow(['Student ID', 'First name'])
    ws.addRow(['SYN1', 'Alex'])
    wb.addWorksheet('Empty')
    const zip = await JSZip.loadAsync(await wb.xlsx.writeBuffer())
    const path = 'xl/worksheets/sheet1.xml'
    const merge = '<mergeCell ref="A30005:B30005"/>'
    zip.file(
      path,
      (await zip.file(path)!.async('string')).replace(
        '</sheetData>',
        `${far}</sheetData><mergeCells count="2">${merge}${merge}</mergeCells>`
      )
    )
    // A part of the workbook SheetJS does not know, which must not matter.
    const book = 'xl/workbook.xml'
    zip.file(
      book,
      (await zip.file(book)!.async('string')).replace('<sheets>', '<somethingNew/><sheets>')
    )
    return zip.generateAsync({ type: 'uint8array' })
  }

  it('a damaged cell past the limit, which SheetJS answers by dropping the sheet, counts as cut off', async () => {
    const far =
      '<row r="20010"><c r="A20010" t="s"><v>999</v></c></row>' +
      '<row r="20011"><c r="A20011" t="inlineStr"><is><t>SYN2</t></is></c></row>'
    const { sheets } = await parseFile('SYNTHETIC.xlsx', await fallbackXlsx(far))
    expect(sheets[0]!.rows).toHaveLength(2)
    expect(sheets[0]!.truncated).toBe(true)
  })

  it('the same file without the damage, and an empty sheet beside it, are not cut off', async () => {
    const { sheets } = await parseFile('SYNTHETIC.xlsx', await fallbackXlsx(''))
    expect(sheets.map((s) => s.truncated)).toEqual([false, false])
  })

  const file = (truncated: boolean) =>
    JSON.stringify({
      fileName: 'SYNTHETIC.xls',
      sheets: [{ name: 'S', rows: [['a'], ['b']], truncated }],
      encoding: null
    })
  const worker = (name: string, then: string): string => {
    const path = join(work, name)
    writeFileSync(
      path,
      `const { parentPort } = require('node:worker_threads')
       parentPort.postMessage({ ok: true, file: ${file(true)}, soFar: true });${then}`
    )
    return path
  }

  it.each([
    ['runs out of time', 'setInterval(() => {}, 1000)'],
    ['runs out of memory', 'const a = []; for (;;) a.push(new Array(1000).fill(a.length))'],
    ['fails', 'throw new Error("no")']
  ])('what was read is kept and marked as cut off when the second look %s', async (what, then) => {
    const path = worker(`${what.replaceAll(' ', '-')}.cjs`, then)
    const got = await parseInWorker(path, 'SYNTHETIC.xls', enc('x'), { memoryMb: 32, timeMs: 3000 })
    expect(got.sheets[0]).toMatchObject({ rows: [['a'], ['b']], truncated: true })
  })

  it('what was read is kept even when the failure arrives first', async () => {
    // Node sends the two separately: about 3 in 100 failures overtake the rows.
    const path = worker('overtake.cjs', 'throw new Error("no")')
    const limits = { memoryMb: 32, timeMs: 30_000 }
    for (let round = 0; round < 25; round++) {
      const all = await Promise.all(
        Array.from({ length: 16 }, () => parseInWorker(path, 'SYNTHETIC.xls', enc('x'), limits))
      )
      for (const got of all) expect(got.sheets[0]!.rows).toEqual([['a'], ['b']])
    }
  }, 60_000)

  it('the finished answer replaces the first one', async () => {
    const path = worker('done.cjs', `parentPort.postMessage({ ok: true, file: ${file(false)} })`)
    const got = await parseInWorker(path, 'SYNTHETIC.xls', enc('x'), { memoryMb: 32, timeMs: 3000 })
    expect(got.sheets[0]!.truncated).toBe(false)
  })
})

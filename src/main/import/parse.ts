import ExcelJS from 'exceljs'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { decodeText } from './decode'
import { KNOWN_HEADERS, norm } from '@shared/importPresets'

// Reads CSV, TSV, XLSX, XLS and ODS into plain rows of text (SPEC.md 4.2).

export interface ParsedSheet {
  name: string
  rows: string[][]
  /** There were more rows than an import reads, so some students may be missing. */
  truncated: boolean
}

export interface ParsedFile {
  fileName: string
  sheets: ParsedSheet[]
  encoding: string | null
}

const MAX_ROWS = 20_000
// No student export has anywhere near this many columns. Both limits are applied
// while parsing, not after, so a small file that declares a huge sheet cannot make
// the parsers build millions of empty cells.
const MAX_COLS = 200

function trimRows(rows: string[][]): string[][] {
  const cleaned = rows
    .slice(0, MAX_ROWS)
    .map((r) => r.slice(0, MAX_COLS).map((c) => (c ?? '').toString().replace(/\r?\n/g, ' ').trim()))
  // Drop trailing empty rows and trailing empty cells.
  while (cleaned.length > 0 && cleaned[cleaned.length - 1]!.every((c) => c === '')) cleaned.pop()
  return cleaned.map((r) => {
    const out = [...r]
    while (out.length > 0 && out[out.length - 1] === '') out.pop()
    return out
  })
}

const hasText = (cells: readonly string[]): boolean => cells.some((c) => c.trim() !== '')

function parseDelimited(text: string): Omit<ParsedSheet, 'name'> {
  const rows: string[][] = []
  let truncated = false
  Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    delimitersToGuess: [',', ';', '\t', '|'],
    skipEmptyLines: false,
    // Reads on past the limit only while the rows are blank, as at the end of most files.
    step: ({ data }, parser) => {
      if (rows.length < MAX_ROWS) rows.push(data)
      else if (hasText(data)) {
        truncated = true
        parser.abort()
      }
    }
  })
  return { rows: trimRows(rows), truncated }
}

async function parseXlsx(bytes: Uint8Array): Promise<ParsedSheet[]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  )
  const sheets: ParsedSheet[] = []
  wb.eachSheet((ws) => {
    const rows: string[][] = []
    let truncated = false
    // Empty rows and cells are left as gaps and filled below, so a far-away cell
    // does not make ExcelJS create every row and cell before it.
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > MAX_ROWS) {
        if (truncated) return
        row.eachCell({ includeEmpty: false }, (cell) => {
          if ((cell.text ?? '').toString().trim() !== '') truncated = true
        })
        return
      }
      const cells: string[] = []
      row.eachCell({ includeEmpty: false }, (cell, col) => {
        if (col <= MAX_COLS) cells[col - 1] = cell.text ?? ''
      })
      rows[rowNumber - 1] = Array.from(cells, (c) => c ?? '')
    })
    sheets.push({ name: ws.name, rows: trimRows(Array.from(rows, (r) => r ?? [])), truncated })
  })
  return sheets
}

/**
 * Whether a sheet read to MAX_ROWS + 1 rows has more than MAX_ROWS. The extra row is
 * looked at because SheetJS reports the full size ("!fullref") only for some formats: not
 * for an HTML table or text saved as .xls. The full size can count formatted but blank
 * rows in an .xls sheet; saying "cut off" then is the safe way to be wrong.
 */
function goesPastLimit(ws: XLSX.WorkSheet): boolean {
  const full = ws['!fullref'] as string | undefined
  if (full && XLSX.utils.decode_range(full).e.r >= MAX_ROWS) return true
  if (!ws['!ref']) return false
  const { s, e } = XLSX.utils.decode_range(ws['!ref'])
  for (let c = s.c; c <= e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: MAX_ROWS, c })] as XLSX.CellObject | undefined
    if (cell && String(cell.w ?? cell.v ?? '').trim() !== '') return true
  }
  return false
}

function parseWithSheetJs(bytes: Uint8Array): ParsedSheet[] {
  // sheetRows also makes SheetJS use the cells actually present, not the size the
  // file declares.
  const wb = XLSX.read(bytes, {
    type: 'array',
    cellDates: false,
    cellText: true,
    // One more than is used, so a longer list can be told from one that just fits.
    sheetRows: MAX_ROWS + 1
  })
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name]
    const truncated = ws !== undefined && goesPastLimit(ws)
    if (ws?.['!ref']) {
      const range = XLSX.utils.decode_range(ws['!ref'])
      range.e.c = Math.min(range.e.c, range.s.c + MAX_COLS - 1)
      range.e.r = Math.min(range.e.r, MAX_ROWS - 1)
      ws['!ref'] = XLSX.utils.encode_range(range)
    }
    const rows = ws
      ? (XLSX.utils.sheet_to_json<string[]>(ws, {
          header: 1,
          raw: false,
          defval: '',
          blankrows: true
        }) as string[][])
      : []
    return { name, rows: trimRows(rows), truncated }
  })
}

export async function parseFile(fileName: string, bytes: Uint8Array): Promise<ParsedFile> {
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase() ?? ''
  if (ext === 'xlsx' || ext === 'xlsm') {
    try {
      return { fileName, sheets: await parseXlsx(bytes), encoding: null }
    } catch {
      // Some "xlsx" files are really other formats; SheetJS reads most of them.
      return { fileName, sheets: parseWithSheetJs(bytes), encoding: null }
    }
  }
  if (ext === 'xls' || ext === 'ods')
    return { fileName, sheets: parseWithSheetJs(bytes), encoding: null }
  if (ext === 'csv' || ext === 'txt' || ext === 'tsv' || ext === '')
    return parseText(fileName, bytes)
  throw new Error(
    `"${fileName}" is not a file Locker Manager can read. Use CSV, Excel (.xlsx or .xls) or OpenDocument (.ods).`
  )
}

function parseText(fileName: string, bytes: Uint8Array): ParsedFile {
  const { text, encoding } = decodeText(bytes)
  return { fileName, sheets: [{ name: fileName, ...parseDelimited(text) }], encoding }
}

/** A pasted table as a file (tab-separated from Excel, or CSV), so it is read like one. */
export function pastedFile(text: string): { name: string; bytes: Uint8Array } {
  return { name: 'Pasted table', bytes: new TextEncoder().encode(text) }
}

export function parsePasted(text: string): ParsedFile {
  const { name, bytes } = pastedFile(text)
  return parseText(name, bytes)
}

/**
 * Finds the header row: the row in the first 20 with the most known header names,
 * needing at least two. Falls back to the first row with two or more filled cells.
 */
export function findHeaderRow(rows: readonly string[][]): number {
  let best = -1
  let bestScore = 1
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const score = (rows[i] ?? []).filter((c) => KNOWN_HEADERS.has(norm(c))).length
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  }
  if (best >= 0) return best
  const firstFull = rows.findIndex((r) => r.filter((c) => c !== '').length >= 2)
  return firstFull >= 0 ? firstFull : 0
}

/** The first sheet with more than one non-empty row. */
export function firstDataSheet(sheets: readonly ParsedSheet[]): number {
  const i = sheets.findIndex((s) => s.rows.filter((r) => r.some((c) => c !== '')).length > 1)
  return i >= 0 ? i : 0
}

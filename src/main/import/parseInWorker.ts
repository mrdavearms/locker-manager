import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import type { ParsedFile } from './parse'

// The row and column limits in parse.ts apply while the spreadsheet libraries read a
// file, but ExcelJS and SheetJS can still build millions of cells first: a 6.5 KB
// workbook with one huge merged range, or an 809-byte OpenDocument file with a
// repeated column, ran the app out of memory and closed it, losing unsaved changes.
// So each file is read in a worker thread with its own memory and time limits; a
// file that goes over them stops only the worker.

export const PARSE_LIMITS = { memoryMb: 1024, timeMs: 2 * 60 * 1000 }

type FromWorker = { ok: true; file: ParsedFile; soFar?: true } | { ok: false; message: string }

/** The built worker, beside the main process bundle (electron.vite.config.ts). */
export const importWorkerPath = (): string => join(__dirname, 'importWorker.cjs')

const tooBig = (name: string): string =>
  `"${name}" is too large or too complicated to read. Open it in Excel, save it as CSV, and import the CSV file instead.`

export function parseInWorker(
  workerPath: string,
  name: string,
  bytes: Uint8Array,
  limits: { memoryMb: number; timeMs: number } = PARSE_LIMITS
): Promise<ParsedFile> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, {
      workerData: { name, bytes },
      resourceLimits: { maxOldGenerationSizeMb: limits.memoryMb }
    })
    let settled = false
    // What was read before a second look at a long file (parse.ts), marked as cut off.
    let soFar: ParsedFile | null = null
    const finish = (fn: () => void): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn()
      void worker.terminate()
    }
    const stopped = (why: string): void =>
      finish(() => (soFar ? resolve(soFar) : reject(new Error(why))))
    const timer = setTimeout(() => stopped(tooBig(name)), limits.timeMs)
    worker.on('message', (m: FromWorker) => {
      if (m.ok && m.soFar) soFar = m.file
      else finish(() => (m.ok ? resolve(m.file) : reject(new Error(m.message))))
    })
    // A failure can arrive before rows sent earlier, so it is only noted here. Node
    // delivers everything the worker sent before 'exit', which always follows.
    let why = tooBig(name)
    worker.once('error', (error: Error & { code?: string }) => {
      if (error.code !== 'ERR_WORKER_OUT_OF_MEMORY')
        why = `"${name}" could not be read (${error.message}).`
    })
    worker.once('exit', () => stopped(why))
  })
}

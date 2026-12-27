import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { channels } from '../../../src/shared/channels'
import { LockerDb } from '../../../src/main/db/db'
import { createNewDatabase } from '../../../src/main/db/newFile'
import { summarise } from '../../../src/main/db/summary'
import { fileSession, initFileService, registerFileHandlers } from '../../../src/main/fileService'
import { tempDir } from './tmp'

// Close file, Open a backup and the demo school each close the open file. When its last
// changes cannot be saved, the person is asked first, as when the app quits.

const TRY_AGAIN = 0
const CLOSE_ANYWAY = 1
const CANCEL = 2

const h = vi.hoisted(() => ({
  userData: '',
  handlers: new Map<string, (event: unknown, raw?: unknown) => Promise<unknown>>(),
  questions: [] as { message: string; buttons?: string[] }[],
  answers: [] as number[],
  backup: '',
  target: ''
}))

vi.mock('electron', () => ({
  app: { getPath: () => h.userData, getVersion: () => '0.1.0', isPackaged: false },
  BrowserWindow: { getAllWindows: () => [], getFocusedWindow: () => null },
  dialog: {
    showMessageBox: async (opts: { message: string; buttons?: string[] }) => {
      if (!opts.buttons) return { response: 0 } // tells, does not ask
      h.questions.push(opts)
      return { response: h.answers.shift() ?? 2 }
    },
    showOpenDialog: async () => ({ canceled: false, filePaths: [h.backup] }),
    showSaveDialog: async () => ({ canceled: false, filePath: h.target })
  },
  ipcMain: {
    handle: (channel: string, fn: (event: unknown, raw?: unknown) => Promise<unknown>) =>
      h.handlers.set(channel, fn)
  },
  shell: {}
}))
vi.mock('electron-log/main', () => {
  const quiet = (): undefined => undefined
  return { default: { info: quiet, warn: quiet, error: quiet } }
})
vi.mock('../../../src/main/update/removeTree', () => ({ removeTree: async () => undefined }))
vi.mock('../../../src/main/update/updater', () => ({ noteFileOpened: () => undefined }))
vi.mock('../../../src/main/renderService', () => ({}))
vi.mock('../../../src/main/registration/registration', () => ({
  enforced: () => false,
  publicKeys: () => [],
  statusFor: () => ({ state: 'registered' })
}))

const call = (channel: string): Promise<unknown> => h.handlers.get(channel)!({})

const openName = (): string | null => {
  const s = fileSession().state
  return s.status === 'open' ? s.summary.schoolName : null
}

async function nameOnDisk(path: string): Promise<string> {
  const db = await LockerDb.fromBytes(new Uint8Array(readFileSync(path)))
  const name = summarise(db).schoolName
  db.close()
  return name
}

async function saveAs(path: string, schoolName: string): Promise<void> {
  const db = await createNewDatabase(
    { operator: 'Setup', machine: 'SETUP-PC', now: () => new Date('2026-10-01T00:00:00Z') },
    { schoolName, appVersion: '0.1.0' }
  )
  writeFileSync(path, db.export())
  db.close()
}

const rename = (name: string): void =>
  fileSession().write({ action: 'school.renamed', entity: 'school' }, (db) =>
    db.run('UPDATE school SET name = $n', { $n: name })
  )

let path = ''

beforeEach(async () => {
  h.userData = tempDir()
  h.questions = []
  h.answers = []
  h.handlers.clear()
  await initFileService()
  registerFileHandlers()
  const folder = tempDir()
  path = join(folder, 'Locker data.lockers')
  h.backup = join(folder, 'A backup.lockers')
  h.target = join(folder, 'Restored.lockers')
  await saveAs(path, 'SYNTHETIC School')
  await saveAs(h.backup, 'SYNTHETIC From Backup')
  expect(await fileSession().open(path)).toEqual({ ok: true })
})
afterEach(async () => {
  await fileSession().close()
})

/** Someone else saved over the file, so the change made here cannot be saved. */
async function cannotSave(): Promise<void> {
  rename('SYNTHETIC Unsaved')
  await saveAs(path, 'SYNTHETIC Someone Else')
  await fileSession().flush()
  expect(fileSession().hasUnsavedChanges).toBe(true)
}

describe.each([
  ['Close file', channels.fileClose, null],
  ['Open a backup', channels.fileOpenBackup, 'SYNTHETIC From Backup'],
  ['The demo school', channels.fileOpenDemo, expect.any(String)]
])('%s', (_name, channel, after) => {
  it('asks before dropping changes that cannot be saved, and Cancel keeps them open', async () => {
    await cannotSave()
    h.answers = [TRY_AGAIN, CANCEL]
    const result = await call(channel)
    expect(h.questions.map((q) => q.message)).toEqual([
      expect.stringMatching(/have not been saved/),
      expect.stringMatching(/have not been saved/)
    ])
    expect(openName()).toBe('SYNTHETIC Unsaved')
    expect(fileSession().hasUnsavedChanges).toBe(true)
    if (channel !== channels.fileClose) expect(result).toMatchObject({ ok: false, cancelled: true })
  })

  it('goes ahead after Close anyway', async () => {
    await cannotSave()
    h.answers = [CLOSE_ANYWAY]
    await call(channel)
    expect(h.questions).toHaveLength(1)
    expect(openName()).toEqual(after)
    expect(openName()).not.toBe('SYNTHETIC Unsaved')
  })

  it('saves and does not ask when the changes can be saved', async () => {
    rename('SYNTHETIC Saved In Time')
    await call(channel)
    expect(h.questions).toEqual([])
    expect(openName()).toEqual(after)
    expect(await nameOnDisk(path)).toBe('SYNTHETIC Saved In Time')
  })
})

import { join } from 'node:path'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { DataFileSession } from '../../../src/main/file/session'
import { initFileService, openFromOs } from '../../../src/main/fileService'
import { tempDir } from './tmp'

// The log says what was refused and what kind of error it was, never in its own words: a
// message can name a student (SPEC.md 8.1). Electron and the log are stand-ins here.

const h = vi.hoisted(() => ({
  userData: '',
  lines: [] as unknown[][],
  shown: [] as { detail?: string }[]
}))

vi.mock('electron', () => ({
  app: { getPath: () => h.userData, getVersion: () => '0.1.0', isPackaged: false },
  BrowserWindow: { getAllWindows: () => [], getFocusedWindow: () => null },
  dialog: { showMessageBox: async (opts: { detail?: string }) => h.shown.push(opts) },
  ipcMain: { handle: () => undefined },
  shell: {}
}))
vi.mock('electron-log/main', () => {
  const add = (...args: unknown[]): unknown => h.lines.push(args)
  return { default: { info: add, warn: add, error: add } }
})
vi.mock('../../../src/main/update/removeTree', () => ({ removeTree: async () => undefined }))
vi.mock('../../../src/main/update/updater', () => ({ noteFileOpened: () => undefined }))
vi.mock('../../../src/main/renderService', () => ({}))
vi.mock('../../../src/main/registration/registration', () => ({
  enforced: () => true,
  publicKeys: () => [],
  statusFor: () => ({ state: 'registered' })
}))
vi.mock('../../../src/main/registration/afterOpen', () => ({
  applyKeysAfterOpen: () =>
    Promise.reject(Object.assign(new Error('SYNTHETIC-Jane O’Example'), { code: 'EPERM' }))
}))

const NAME = 'SYNTHETIC-Jane O’Example'

beforeAll(async () => {
  h.userData = tempDir()
  await initFileService()
})
beforeEach(() => {
  h.lines = []
  h.shown = []
})

it('a refused open logs the step, and shows the reason only on screen', async () => {
  vi.spyOn(DataFileSession.prototype, 'open').mockResolvedValueOnce({
    ok: false,
    message: `${NAME} already has a locker.`
  })
  await openFromOs(join(h.userData, 'Locker data.lockers'))
  expect(h.shown).toMatchObject([{ detail: expect.stringContaining(NAME) }])
  expect(h.lines).toEqual([['open refused', { step: 'open' }]])
})

it('a registration key that cannot be copied logs the kind of error only', async () => {
  vi.spyOn(DataFileSession.prototype, 'open').mockResolvedValueOnce({ ok: true })
  await openFromOs(join(h.userData, 'Locker data.lockers'))
  expect(h.lines).toEqual([
    ['could not copy the registration key', { error: 'Error', code: 'EPERM' }]
  ])
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CheckRecord } from '../../../src/main/update/lastCheck'
import { tempDir } from '../file/tmp'

// How the updater feeds the "checks have failed for 30 days" note (lastCheck.ts): which
// electron-updater events count as a working check, and which status the window gets.

type FakeUpdater = EventEmitter & {
  checkForUpdates: ReturnType<typeof vi.fn>
  downloadUpdate: ReturnType<typeof vi.fn>
}

const h = vi.hoisted(() => ({
  userData: '',
  updater: undefined as unknown as FakeUpdater
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => h.userData,
    getVersion: () => '0.13.2',
    on: () => undefined,
    quit: () => undefined
  },
  BrowserWindow: { getAllWindows: () => [] },
  shell: { openExternal: async () => undefined }
}))
vi.mock('electron-log/main', () => ({
  default: { info: () => undefined, warn: () => undefined, error: () => undefined }
}))
vi.mock('electron-updater', async () => {
  const { EventEmitter } = await import('node:events')
  const updater = new EventEmitter() as FakeUpdater
  updater.checkForUpdates = vi.fn(async () => null)
  updater.downloadUpdate = vi.fn(async () => [])
  h.updater = updater
  return { autoUpdater: updater }
})
vi.mock('../../../src/main/update/macInstaller', () => ({
  installMacUpdate: () => undefined,
  prepareMacUpdate: async () => '/tmp/none.app'
}))

const day = 24 * 60 * 60 * 1000
const start = new Date('2026-12-01T09:00:00Z')
const info = { version: '0.14.0', files: [], path: '', sha512: '', releaseDate: '' }

async function load(autoInstall = true) {
  vi.resetModules()
  // The fake electron-updater is made once; drop the earlier tests' listeners and calls.
  if (h.updater) {
    h.updater.removeAllListeners()
    h.updater.checkForUpdates.mockClear()
    h.updater.downloadUpdate.mockClear()
  }
  const updater = await import('../../../src/main/update/updater')
  updater.setupUpdater(
    'auto',
    { autoInstall, channel: 'stable', autoCheck: false },
    { macSelfInstall: false, lastMacResult: null, closeFile: async () => undefined }
  )
  // An update found later than start-up waits for a restart instead of installing now.
  updater.noteFileOpened()
  return updater
}

function record(): CheckRecord {
  return JSON.parse(readFileSync(join(h.userData, 'update-check.json'), 'utf8')) as CheckRecord
}

function at(time: number): void {
  vi.setSystemTime(new Date(time))
}

beforeEach(() => {
  h.userData = tempDir()
  vi.useFakeTimers({ toFake: ['Date'] })
  at(start.getTime())
})
afterEach(() => {
  vi.useRealTimers()
})

describe('update checks and the 30-day note', () => {
  it('counts "no update" as a working check', async () => {
    await load()
    at(start.getTime() + 5 * day)
    h.updater.emit('update-not-available', info)
    expect(record()).toEqual({ since: new Date(start.getTime() + 5 * day).toISOString() })
  })

  it('warns after 30 days of failed checks, giving the last good date', async () => {
    const updater = await load()
    h.updater.emit('error', new Error('net::ERR_PROXY_CONNECTION_FAILED'))
    expect(record().failingSince).toBe(start.toISOString())
    for (let d = 1; d <= 3; d++) {
      at(start.getTime() + d * day)
      h.updater.emit('error', new Error('blocked'))
    }
    at(start.getTime() + 29 * day)
    h.updater.emit('error', new Error('blocked'))
    expect(updater.getUpdateStatus()).not.toHaveProperty('staleSince')
    at(start.getTime() + 30 * day)
    h.updater.emit('error', new Error('blocked'))
    expect(updater.getUpdateStatus()).toMatchObject({
      state: 'error',
      manual: false,
      staleSince: start.toISOString()
    })
  })

  it('does not warn on the first failure after a long break (school holidays)', async () => {
    const updater = await load()
    h.updater.emit('update-not-available', info)
    at(start.getTime() + 60 * day)
    h.updater.emit('error', new Error('Wi-Fi not up yet'))
    expect(updater.getUpdateStatus()).not.toHaveProperty('staleSince')
    expect(record().failingSince).toBe(new Date(start.getTime() + 60 * day).toISOString())
  })

  it('does not warn when the last check before the break failed too', async () => {
    const updater = await load()
    h.updater.emit('error', new Error('woke from sleep before the network'))
    at(start.getTime() + 60 * day)
    h.updater.emit('error', new Error('Wi-Fi not up yet'))
    expect(updater.getUpdateStatus()).not.toHaveProperty('staleSince')
    expect(record().failures).toBe(2)
  })

  it('a good check clears the failures', async () => {
    const updater = await load()
    h.updater.emit('error', new Error('blocked'))
    at(start.getTime() + 31 * day)
    h.updater.emit('update-not-available', info)
    expect(record().failingSince).toBeUndefined()
    h.updater.emit('error', new Error('blocked once'))
    expect(updater.getUpdateStatus()).not.toHaveProperty('staleSince')
  })

  it('finding an update that then fails to download is not a working check', async () => {
    const updater = await load()
    for (let d = 0; d < 4; d++) {
      at(start.getTime() + d * day)
      h.updater.emit('error', new Error('blocked'))
    }
    at(start.getTime() + 30 * day)
    // github.com answers, but the download server is blocked.
    h.updater.emit('update-available', info)
    expect(h.updater.downloadUpdate).toHaveBeenCalled()
    expect(record().failingSince).toBe(start.toISOString())
    h.updater.emit('error', new Error('release-assets.githubusercontent.com blocked'))
    expect(updater.getUpdateStatus()).toMatchObject({
      state: 'error',
      staleSince: start.toISOString()
    })
  })

  it('a finished download is a working check', async () => {
    const updater = await load()
    h.updater.emit('error', new Error('blocked'))
    at(start.getTime() + 10 * day)
    h.updater.emit('update-available', info)
    h.updater.emit('update-downloaded', info)
    expect(updater.getUpdateStatus()).toMatchObject({ state: 'ready', version: '0.14.0' })
    expect(record()).toEqual({ since: new Date(start.getTime() + 10 * day).toISOString() })
  })

  it('finding an update counts when no download follows (download page only)', async () => {
    await load(false)
    at(start.getTime() + 3 * day)
    h.updater.emit('update-available', info)
    expect(h.updater.downloadUpdate).not.toHaveBeenCalled()
    expect(record()).toEqual({ since: new Date(start.getTime() + 3 * day).toISOString() })
  })

  it('a check started by hand reports itself as manual, so only its own error shows', async () => {
    const updater = await load()
    h.updater.emit('error', new Error('blocked'))
    at(start.getTime() + 40 * day)
    h.updater.checkForUpdates.mockImplementationOnce(async () => {
      h.updater.emit('error', new Error('blocked'))
      return null
    })
    await updater.checkForUpdates(true)
    expect(updater.getUpdateStatus()).toMatchObject({ state: 'error', manual: true })
  })
})

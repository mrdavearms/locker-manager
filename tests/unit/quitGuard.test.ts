import { afterEach, describe, expect, it, vi } from 'vitest'
import { nodeFs, type FsPort } from '../../src/main/file/fsPort'
import { Preferences } from '../../src/main/prefs/preferences'
import { quitGuard, type QuitSteps } from '../../src/main/quitGuard'
import { allocatedDemo } from './fixtures'
import { tempDir } from './file/tmp'

// Quitting waits a moment for this computer's settings to be written, so quitting right
// after a fifth wrong PIN does not lose the count. It must never stop the app quitting.

const slowRename = (ms: number): FsPort => ({
  ...nodeFs,
  rename: async (from, to) => {
    await new Promise((r) => setTimeout(r, ms))
    await nodeFs.rename(from, to)
  }
})

afterEach(() => vi.resetModules())

describe('waiting for the preferences to be written', () => {
  it('finishes a slow write, so a fifth wrong PIN still counts after quitting at once', async () => {
    const dir = tempDir()
    const { db, ctx } = await allocatedDemo()
    const privacy = await import('../../src/main/privacy')
    const prefs = new Preferences(dir, slowRename(150))
    await prefs.load()
    privacy.keepPinTriesIn(prefs)
    privacy.setPin(db, ctx, '4821', null)
    for (let i = 0; i < 5; i++) expect(() => privacy.unlockCodes(db, '0000')).toThrow(/not right/)
    expect(prefs.writing).toBe(true)
    await prefs.flush(5000)
    expect(prefs.writing).toBe(false)
    const [kept] = Object.values((await new Preferences(dir).load()).pinTries)
    expect(kept!.waitUntil).toBeGreaterThan(Date.now())
  })

  it('gives up at the limit, and does not mind a write that fails', async () => {
    const stuck = new Preferences(tempDir(), slowRename(5000))
    void stuck.update((p) => ({ ...p, operatorName: 'Hannah' })).catch(() => undefined)
    const started = Date.now()
    await stuck.flush(50)
    expect(Date.now() - started).toBeLessThan(3000)

    const full = new Preferences(tempDir(), {
      ...nodeFs,
      writeNewFileDurable: async () => {
        throw new Error('no space')
      }
    })
    const write = full.update((p) => ({ ...p, operatorName: 'Hannah' }))
    await full.flush(2000)
    expect(full.writing).toBe(false)
    await expect(write).rejects.toThrow(/no space/)
  })
})

/** The steps index.ts gives, each noting that it ran. */
function steps(over: Partial<QuitSteps> = {}) {
  const ran: string[] = []
  const note = (name: string) => async (): Promise<void> => void ran.push(name)
  const all: QuitSteps = {
    ready: () => true,
    fileOpen: () => false,
    settingsWriting: () => false,
    forUpdate: () => false,
    readyToClose: async () => (ran.push('ask'), true),
    closeFile: note('close'),
    flushSettings: note('flush'),
    quit: () => void ran.push('quit'),
    onQuitting: () => void ran.push('quitting'),
    ...over
  }
  const guard = quitGuard(all)
  /** One before-quit event; true when quitting was held back. */
  const quit = (): boolean => {
    let held = false
    guard({ preventDefault: () => (held = true) })
    return held
  }
  return { ran, quit }
}
const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 10))

describe('quitting', () => {
  it('goes straight through with nothing to wait for, or when start-up failed', () => {
    for (const s of [steps(), steps({ ready: () => false, settingsWriting: () => true })]) {
      expect(s.quit()).toBe(false)
      expect(s.ran).toEqual(['quitting'])
    }
  })

  it('with a file open: asks, closes it, writes the settings, then quits once', async () => {
    const s = steps({ fileOpen: () => true })
    expect(s.quit()).toBe(true)
    expect(s.quit()).toBe(true)
    await settled()
    expect(s.ran).toEqual(['ask', 'close', 'flush', 'quitting', 'quit'])
    expect(s.quit()).toBe(false)
  })

  it('stays open when the person chooses Cancel, and can be asked again', async () => {
    const s = steps({ fileOpen: () => true, readyToClose: async () => false })
    s.quit()
    await settled()
    expect(s.ran).toEqual([])
    expect(s.quit()).toBe(true)
  })

  it('with the file already closed, waits only for the settings', async () => {
    const s = steps({ settingsWriting: () => true })
    expect(s.quit()).toBe(true)
    await settled()
    expect(s.ran).toEqual(['flush', 'quitting', 'quit'])
    // Still being written at the limit: quits all the same.
    expect(s.quit()).toBe(false)
  })

  it('quits even when closing the file or writing the settings goes wrong', async () => {
    const bad = async (): Promise<void> => {
      throw new Error('SYNTHETIC fault')
    }
    const s = steps({ fileOpen: () => true, closeFile: bad, flushSettings: bad })
    s.quit()
    await settled()
    expect(s.ran).toEqual(['ask', 'quitting', 'quit'])
  })

  it('never holds back a quit that is installing an update', () => {
    const s = steps({ settingsWriting: () => true, forUpdate: () => true })
    expect(s.quit()).toBe(false)
    expect(s.ran).toEqual(['quitting'])
  })
})

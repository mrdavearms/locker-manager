// What happens between "quit" and the app going away (index.ts, before-quit). Never quit
// with unsaved changes or a held edit lock (SPEC.md 6.2, 9.3), and give this computer's
// settings a moment to be written: they hold the count of wrong PINs. Electron-free.

export interface QuitSteps {
  /** False when start-up failed before the data-file service existed. */
  ready: () => boolean
  fileOpen: () => boolean
  /** This computer's settings are still being written. */
  settingsWriting: () => boolean
  /** An update is being installed: its own steps have closed the file and need the quit now. */
  forUpdate: () => boolean
  /** Saves, and asks when the changes cannot be saved. False to stay open. */
  readyToClose: () => Promise<boolean>
  closeFile: () => Promise<void>
  /** Waits for the settings, for a short time at most. */
  flushSettings: () => Promise<void>
  quit: () => void
  /** Nothing will hold the app back from here. */
  onQuitting: () => void
}

export function quitGuard(s: QuitSteps): (event: { preventDefault: () => void }) => void {
  let done = false
  let asking = false
  const wait = (): boolean => s.fileOpen() || (s.settingsWriting() && !s.forUpdate())
  return (event) => {
    if (done || !s.ready() || !wait()) {
      s.onQuitting()
      return
    }
    event.preventDefault()
    if (asking) return
    asking = true
    void (async () => {
      if (s.fileOpen()) {
        if (!(await s.readyToClose())) return
        await s.closeFile().catch(() => undefined)
      }
      await s.flushSettings().catch(() => undefined)
      done = true
      s.onQuitting()
      s.quit()
    })().finally(() => {
      asking = false
    })
  }
}

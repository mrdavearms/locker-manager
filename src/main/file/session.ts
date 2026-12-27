import { basename, dirname, join } from 'node:path'
import type {
  BackupPreview,
  BackupView,
  ConflictView,
  FileProblemView,
  FileState,
  ReadOnlyView
} from '@shared/fileState'
import { loadSqlJs, LockerDb } from '../db/db'
import { appendAudit, getMeta, type AuditEntry, type OperatorContext } from '../db/context'
import { migrate, schemaState } from '../db/migrate'
import { repairSchemaObjects } from '../db/schemaGuard'
import { historyOnlyIn, summarise } from '../db/summary'
import { saveAtomically, SaveFailedError } from './atomicSave'
import { carryAppendOnly, keepPrivacy } from './carryForward'
import {
  BACKUP_FOLDER_NAME,
  backupFileName,
  backupStem,
  compressBackup,
  listBackups,
  readBackupFile,
  sharedBackupDir,
  writeBackup,
  type BackupPolicy
} from './backups'
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  writeSync
} from 'node:fs'
import { gzipSync } from 'node:zlib'
import { errorFacts, saveFailedMessage, type LogDetail } from './errorFacts'
import { errorCode, type FsPort } from './fsPort'
import { sha256 } from './hash'
import {
  acquireLock,
  heartbeat,
  HEARTBEAT_MS,
  lockPathFor,
  readLock,
  releaseLock,
  classifyLock,
  observeLock,
  processAlive,
  STALE_AFTER_MS,
  takeOverLock,
  type LockInfo,
  type LockSeen
} from './lockFile'
import { readDataFile, readProblemMessage } from './readDataFile'
import { BackupRulesSchema, DEFAULT_BACKUP_RULES, fullBackupRules } from '@shared/storage'
import { getSetting } from '../repos/settings'
import {
  baseName,
  findConflictCopies,
  leftoverTempFiles,
  locationWarning,
  locationWarningMessage
} from './siblings'

type Timer = ReturnType<typeof setTimeout>

const NEWER_CONFLICT_MESSAGE =
  'The other version was saved by a newer version of Locker Manager, so this computer cannot replace it. Choose Keep the other version: your version is kept as a backup first. Then update Locker Manager on this computer to make changes.'

const ONLY_IN_MEMORY_MESSAGE =
  'Editing was taken over on another computer, and no backup of your last changes could be written. They are only in this window now. Free up some space on this computer, then close the file: Locker Manager will try again to keep them as a backup.'

const NEWER_FILE_MESSAGE =
  'This file has been updated by a newer version of Locker Manager. It is open for viewing only. Update Locker Manager on this computer to change it.'

/** Where the session's own log lines go. Details never name a student or hold a code. */
export interface SessionLog {
  info: (event: string, detail?: LogDetail) => void
  warn: (event: string, detail?: LogDetail) => void
}

export interface SessionDeps {
  fs: FsPort
  log?: SessionLog
  appVersion: string
  /** Read at the moment of each change, so a renamed operator applies at once. */
  operator: () => { operator: string; machine: string }
  now: () => Date
  randomSuffix: () => string
  /** This computer's own backup folder (SPEC.md 6.5). */
  localBackupRoot: string
  sessionId: string
  pid: number
  /** Whether a process runs on this computer; defaults to asking the system. */
  processAlive?: (pid: number) => boolean
  env: { home: string; tmpDir: string; platform: NodeJS.Platform }
  /** Sync copies the operator has said are not copies. */
  ignoredCopies?: (dataPath: string) => string[]
  onChange?: (state: FileState) => void
  /** Told when closing could not save the changes (they are kept as a backup). */
  onCloseWarning?: (message: string) => void
  saveDelayMs?: number
  heartbeatMs?: number
  pollMs?: number
  saveRetryMs?: number
  /** How long closing waits for a save (default 20 seconds). */
  saveWaitMs?: number
  backupPolicy?: BackupPolicy
  /**
   * Whether this copy may edit the file just read (registration). False opens it
   * read-only without touching the edit lock. Missing means always true.
   */
  mayEdit?: (db: LockerDb) => boolean
  timers?: {
    setTimeout: (fn: () => void, ms: number) => Timer
    clearTimeout: (t: Timer) => void
  }
}

export type OpenResult = { ok: true } | { ok: false; message: string }

/** A change that can be made again on another version of the file (SPEC.md 6.4 merge). */
export interface Replayable {
  method: string
  params: unknown
}

interface JournalEntry {
  action: string
  at: string
  replay: Replayable | null
}

export type ReplayFn = (db: LockerDb, ctx: OperatorContext, change: Replayable) => void

interface Open {
  path: string
  db: LockerDb
  /** Hash of the file on disk as last read or written by us; null = it must not exist. */
  hash: string | null
  mtimeMs: number
  size: number
  mode: 'edit' | 'read_only'
  readOnly: ReadOnlyView | null
  dirty: boolean
  /** Incremented on every change; a save clears dirty only if nothing changed meanwhile. */
  changeCounter: number
  saving: boolean
  saveAgain: boolean
  lastSavedAt: string | null
  lastBackupAt: string | null
  /** Hash of the version last backed up on save: a save retried after a failure
   * backs up the same version only once (stability audit, finding 9). */
  lastBackupHash: string | null
  problems: FileProblemView[]
  conflict: (ConflictView & { diskBytes: Uint8Array | null; diskHash: string | null }) | null
  conflictCopies: string[]
  locationWarning: string | null
  openedAt: string
  revision: number
  /** Snapshots before each change, newest last (SPEC.md 4.12). */
  undo: { bytes: Uint8Array; action: string }[]
  redo: { bytes: Uint8Array; action: string }[]
  /** Changes made since the last save, in order: what a merge can add to another version. */
  journal: JournalEntry[]
  redoJournal: JournalEntry[]
  /** The changeCounter last kept as an "unsaved changes at close" backup on this computer. */
  keptAtChange: number | null
  /**
   * Someone took over editing and this computer's unsaved changes could not be backed up
   * anywhere: they are only in memory, so nothing may replace them.
   */
  onlyInMemory: boolean
  /** The save failure last logged: retries every 10 seconds must not fill the log. */
  loggedSaveFailure: string | null
}

const UNSAVED_AT_CLOSE = 'unsaved changes at close'

const UNDO_STEPS = 50
const UNDO_BYTES = 200 * 1024 * 1024

const DAY = 24 * 60 * 60 * 1000

/** The school's backup rules from the file (Settings, Storage), else the defaults. */
export function backupPolicyFor(db: LockerDb): BackupPolicy {
  const r = fullBackupRules(
    getSetting(db, 'storage.backupRules', BackupRulesSchema, DEFAULT_BACKUP_RULES)
  )
  return {
    keepAllDays: r.keepAllDays,
    hourlyDays: r.hourlyDays,
    dailyDays: r.dailyDays,
    maxBytes: r.maxMb * 1024 * 1024
  }
}

export class DataFileSession {
  private cur: Open | null = null
  /** What this computer has seen of the open file's lock, by its own clock (finding 10). */
  private lockSeen: LockSeen | null = null
  private saveTimer: Timer | null = null
  private tickTimer: Timer | null = null
  private readonly me: LockInfo

  constructor(private readonly d: SessionDeps) {
    const op = d.operator()
    this.me = {
      format: 1,
      sessionId: d.sessionId,
      operator: op.operator,
      computer: op.machine,
      appVersion: d.appVersion,
      pid: d.pid,
      startedAt: d.now().toISOString(),
      heartbeatAt: d.now().toISOString()
    }
  }

  // ---------------------------------------------------------------- state

  get state(): FileState {
    const c = this.cur
    if (!c) return { status: 'closed' }
    const conflict = c.conflict
    return {
      status: 'open',
      path: c.path,
      fileName: basename(c.path),
      folder: dirname(c.path),
      mode: c.mode,
      readOnly: c.readOnly,
      summary: summarise(c.db),
      dirty: c.dirty,
      unsavedOnlyHere: c.onlyInMemory && c.dirty && c.keptAtChange !== c.changeCounter,
      saving: c.saving,
      lastSavedAt: c.lastSavedAt,
      lastBackupAt: c.lastBackupAt,
      problems: c.problems,
      conflict: conflict
        ? {
            reason: conflict.reason,
            copyName: conflict.copyName,
            mine: conflict.mine,
            theirs: conflict.theirs,
            onlyMine: conflict.onlyMine,
            onlyTheirs: conflict.onlyTheirs,
            myChanges: conflict.myChanges
          }
        : null,
      conflictCopies: c.conflictCopies,
      locationWarning: c.locationWarning,
      openedAt: c.openedAt,
      revision: c.revision,
      undo: {
        canUndo: c.mode === 'edit' && !c.conflict && c.undo.length > 0,
        undoAction: c.undo[c.undo.length - 1]?.action ?? null,
        canRedo: c.mode === 'edit' && !c.conflict && c.redo.length > 0,
        redoAction: c.redo[c.redo.length - 1]?.action ?? null
      }
    }
  }

  get isOpen(): boolean {
    return this.cur !== null
  }

  get hasUnsavedChanges(): boolean {
    return this.cur?.dirty === true
  }

  get isSaving(): boolean {
    return this.cur?.saving === true
  }

  private emit(): void {
    this.d.onChange?.(this.state)
  }

  /** Logs one event. A log that cannot be written must never stop a save. */
  private note(level: keyof SessionLog, event: string, detail?: LogDetail): void {
    try {
      this.d.log?.[level](event, detail)
    } catch {
      // nothing to tell and nowhere to tell it
    }
  }

  private ctx(): OperatorContext {
    const op = this.d.operator()
    return { operator: op.operator, machine: op.machine, now: this.d.now }
  }

  private lockDeps(path = this.cur?.path ?? '') {
    const op = this.d.operator()
    const me: LockInfo = { ...this.me, operator: op.operator, computer: op.machine }
    return {
      fs: this.d.fs,
      lockPath: lockPathFor(path),
      me,
      now: this.d.now,
      randomSuffix: this.d.randomSuffix,
      processAlive: this.d.processAlive ?? processAlive,
      seen: this.lockSeen
    }
  }

  private problem(kind: FileProblemView['kind'], message: string): void {
    if (!this.cur) return
    this.cur.problems = [
      ...this.cur.problems.filter((p) => p.kind !== kind),
      { kind, message, at: this.d.now().toISOString() }
    ]
  }

  private clearProblem(kind: FileProblemView['kind']): void {
    if (!this.cur) return
    this.cur.problems = this.cur.problems.filter((p) => p.kind !== kind)
  }

  private get timers() {
    return (
      this.d.timers ?? {
        setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
        clearTimeout: (t: Timer) => clearTimeout(t)
      }
    )
  }

  // ----------------------------------------------------------------- open

  /** Creates a new data file at path. Fails if a file is already there. */
  async createNew(path: string, db: LockerDb): Promise<OpenResult> {
    const notKept = await this.onlyCopyNotKept()
    if (notKept) {
      db.close()
      return notKept
    }
    if (this.cur) await this.close()
    const bytes = db.export()
    try {
      const out = await saveAtomically({
        fs: this.d.fs,
        path,
        bytes,
        expectedHash: null,
        randomSuffix: this.d.randomSuffix
      })
      if (out.kind === 'conflict')
        return {
          ok: false,
          message: 'A file with that name is already there. Choose another name.'
        }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    } finally {
      db.close()
    }
    return this.open(path)
  }

  async open(path: string): Promise<OpenResult> {
    const notKept = await this.onlyCopyNotKept()
    if (notKept) return notKept
    if (this.cur) await this.close()
    const read = await readDataFile(this.d.fs, path)
    if (!read.ok) return { ok: false, message: readProblemMessage(read.problem) }

    // The database engine failing to start is not the file's fault: say so, so
    // nobody restores a backup they did not need (stability audit, start-up F10).
    try {
      await loadSqlJs()
    } catch (error) {
      return {
        ok: false,
        message: `Locker Manager could not start its database engine (${error instanceof Error ? error.message : String(error)}). Your file has not been touched. Close Locker Manager and open it again.`
      }
    }
    let db: LockerDb
    try {
      db = await LockerDb.fromBytes(read.bytes)
    } catch {
      return { ok: false, message: readProblemMessage('not_a_data_file') }
    }
    const problems = db.integrityProblems()
    if (problems.length > 0) {
      db.close()
      return {
        ok: false,
        message: `This file is damaged (${problems[0] ?? 'integrity check failed'}). Choose Open a backup… on the first screen to use one from the "${BACKUP_FOLDER_NAME}" folder beside it.`
      }
    }

    const now = this.d.now().toISOString()
    this.cur = {
      path,
      db,
      hash: read.hash,
      mtimeMs: read.mtimeMs,
      size: read.size,
      mode: 'read_only',
      readOnly: null,
      dirty: false,
      changeCounter: 0,
      saving: false,
      saveAgain: false,
      lastSavedAt: null,
      lastBackupAt: null,
      lastBackupHash: null,
      problems: [],
      conflict: null,
      conflictCopies: [],
      journal: [],
      redoJournal: [],
      locationWarning: null,
      openedAt: now,
      revision: 0,
      undo: [],
      redo: [],
      keptAtChange: null,
      onlyInMemory: false,
      loggedSaveFailure: null
    }
    const c = this.cur

    const schema = schemaState(db)
    if (schema.kind === 'newer') {
      c.readOnly = {
        reason: 'newer_version',
        holder: null,
        canTakeOver: false,
        canStartEditing: false
      }
    } else {
      // An unregistered copy only looks: it never writes, refreshes or takes over the
      // edit lock, so a colleague who is editing is never disturbed (registration 7.4).
      // If the check itself fails, the file opens read-only: looking is always safe.
      const mayEdit = this.mayEditNow(c)
      this.lockSeen = null
      let lock: Awaited<ReturnType<typeof acquireLock>> | null = null
      if (mayEdit) {
        this.lockSeen = observeLock(
          null,
          await readLock(this.d.fs, lockPathFor(path)),
          this.d.now().getTime()
        )
        lock = await acquireLock(this.lockDeps()).catch((error: unknown) => {
          this.note('warn', 'edit lock failed', errorFacts(error))
          return null
        })
        if (lock?.result === 'acquired') this.note('info', 'edit lock acquired')
        else if (lock) this.note('info', 'edit lock not available', { result: lock.result })
      }
      if (!mayEdit) {
        c.readOnly = {
          reason: 'unregistered',
          holder: null,
          canTakeOver: false,
          canStartEditing: false
        }
      } else if (lock === null) {
        this.problem(
          'lock_failed',
          'Could not write the edit lock beside the file. Opening read-only.'
        )
        c.readOnly = { reason: 'locked', holder: null, canTakeOver: true, canStartEditing: false }
      } else if (lock.result === 'acquired') {
        c.mode = 'edit'
      } else {
        c.readOnly = {
          reason: lock.result === 'held' ? 'locked' : 'stale_lock',
          holder: lock.info ? holderView(lock.info) : null,
          canTakeOver: lock.result === 'stale',
          canStartEditing: false
        }
      }
      try {
        // Triggers or views nobody in the app made are removed before anything runs
        // (schemaGuard.ts), and recorded when this computer is editing.
        const repaired = await repairSchemaObjects(db)
        if (repaired.removed.length + repaired.restored.length > 0 && c.mode === 'edit') {
          appendAudit(db, this.ctx(), {
            action: 'file.schema_repaired',
            entity: 'file',
            after: repaired
          })
          this.markChanged()
        }
        if (schema.kind === 'older') {
          if (c.mode === 'edit') {
            // SPEC.md 6.6: named backup, migrate, verify, save.
            await this.backupBytes(read.bytes, `before update to ${this.d.appVersion}`)
            migrate(db)
            await repairSchemaObjects(db)
            appendAudit(db, this.ctx(), {
              action: 'file.migrated',
              entity: 'file',
              after: { from: schema.from, to: schema.to, appVersion: this.d.appVersion }
            })
            this.note('info', 'file migrated', { from: schema.from, to: schema.to })
            this.markChanged()
            await this.flush()
          } else {
            // Viewing only: bring it up to date in memory, never write it.
            migrate(db)
            await repairSchemaObjects(db)
          }
        }
      } catch (error) {
        this.note('warn', schema.kind === 'older' ? 'migration failed' : 'schema check failed', {
          ...errorFacts(error),
          ...(schema.kind === 'older' ? { from: schema.from, to: schema.to } : {})
        })
        // Nothing has been written to the file yet; give back the edit lock so
        // nobody else is shut out by a file this computer could not open.
        if (c.mode === 'edit') await releaseLock(this.lockDeps()).catch(() => undefined)
        db.close()
        this.cur = null
        this.emit()
        const why = error instanceof Error ? error.message : String(error)
        return {
          ok: false,
          message: `This file could not be ${schema.kind === 'older' ? 'updated for' : 'opened in'} this version of the app (${why}). The file was not changed.`
        }
      }
    }

    await this.scanSiblings()
    const newest = (await this.listAllBackups())[0]
    if (newest) c.lastBackupAt = newest.at
    const w = locationWarning(path, this.d.env)
    c.locationWarning = w ? locationWarningMessage(w, path) : null
    this.startTicking()
    this.emit()
    return { ok: true }
  }

  private async scanSiblings(): Promise<void> {
    const c = this.cur
    if (!c) return
    const folder = dirname(c.path)
    const name = basename(c.path)
    let siblings: string[]
    try {
      siblings = await this.d.fs.readdir(folder)
    } catch {
      return
    }
    // An ignored copy is remembered with its size and time, so a later copy with the
    // same name (OneDrive names them after the computer) is shown again (finding 8).
    const ignored = new Set(this.d.ignoredCopies?.(c.path) ?? [])
    const shown: string[] = []
    for (const copy of findConflictCopies(name, siblings)) {
      const key = await this.copyKey(join(folder, copy), copy)
      if (key === null || !ignored.has(key)) shown.push(copy)
    }
    c.conflictCopies = shown
    // Leftovers older than a day are tidied (SPEC.md 6.3). Younger ones may be
    // another computer's save in progress.
    for (const leftover of leftoverTempFiles(name, siblings)) {
      try {
        const s = await this.d.fs.stat(join(folder, leftover))
        if (this.d.now().getTime() - s.mtimeMs > DAY) await this.d.fs.unlink(join(folder, leftover))
      } catch {
        // best effort
      }
    }
  }

  // --------------------------------------------------------------- change

  /**
   * Runs one change in a transaction with its history entry, then schedules a
   * save. The entry may be built from the change's result (for example a new id).
   */
  write<T>(
    entry: AuditEntry | ((result: T) => AuditEntry),
    fn: (db: LockerDb, ctx: OperatorContext) => T,
    replay: Replayable | null = null
  ): T {
    const c = this.cur
    if (!c) throw new Error('No file is open.')
    if (this.closing) throw new Error('This file is closing. Open it again to make changes.')
    if (c.mode !== 'edit') throw new Error('This file is open read-only.')
    if (c.conflict) throw new Error('Sort out the conflict before making changes.')
    const ctx = this.ctx()
    const before = c.db.export()
    let action = ''
    const result = c.db.transaction(() => {
      const r = fn(c.db, ctx)
      const e = typeof entry === 'function' ? entry(r) : entry
      action = e.action
      appendAudit(c.db, ctx, e)
      return r
    })
    this.pushUndo(c, { bytes: before, action })
    c.redo = []
    // A PIN change cannot be undone: that would let anyone at the computer remove it.
    if (action.startsWith('privacy.pin')) c.undo = []
    c.journal.push({ action, at: ctx.now().toISOString(), replay })
    c.redoJournal = []
    this.markChanged()
    this.emit()
    return result
  }

  private pushUndo(c: Open, step: { bytes: Uint8Array; action: string }): void {
    c.undo.push(step)
    let total = c.undo.reduce((n, u) => n + u.bytes.byteLength, 0)
    while (c.undo.length > UNDO_STEPS || (total > UNDO_BYTES && c.undo.length > 1)) {
      total -= c.undo.shift()!.bytes.byteLength
    }
  }

  /**
   * Puts back the file as it was before the last change. History is append-only,
   * so every history line written since that snapshot is copied into it, then
   * the undo itself is recorded.
   */
  async undo(): Promise<OpenResult> {
    return this.stepBack('undo')
  }

  async redo(): Promise<OpenResult> {
    return this.stepBack('redo')
  }

  private async stepBack(kind: 'undo' | 'redo'): Promise<OpenResult> {
    const c = this.cur
    if (!c) return { ok: false, message: 'No file is open.' }
    if (c.mode !== 'edit' || c.conflict || this.closing)
      return { ok: false, message: 'Nothing can be undone right now.' }
    const from = kind === 'undo' ? c.undo : c.redo
    const to = kind === 'undo' ? c.redo : c.undo
    const step = from.at(-1)
    if (!step)
      return {
        ok: false,
        message: kind === 'undo' ? 'There is nothing to undo.' : 'There is nothing to redo.'
      }
    const unchanged = this.watch(c)
    const next = await LockerDb.fromBytes(step.bytes)
    if (!unchanged()) {
      next.close()
      return {
        ok: false,
        message: `The file changed while this was happening. Nothing was ${kind === 'undo' ? 'undone' : 'redone'}.`
      }
    }
    const current = c.db.export()
    try {
      // History, reveal and print records may point at students or lockers the older snapshot does not
      // have yet; history is kept whole, so the link check is off while copying (carryForward.ts).
      next.run('PRAGMA foreign_keys = OFF')
      next.transaction(() => {
        carryAppendOnly(c.db, next)
        appendAudit(next, this.ctx(), {
          action: kind === 'undo' ? 'undo' : 'redo',
          entity: 'file',
          reason: step.action
        })
      })
      next.run('PRAGMA foreign_keys = ON')
    } catch (error) {
      next.close()
      return {
        ok: false,
        message: `That could not be ${kind === 'undo' ? 'undone' : 'redone'}: ${error instanceof Error ? error.message : String(error)}`
      }
    }
    from.pop()
    to.push({ bytes: current, action: step.action })
    if (kind === 'undo') {
      const j = c.journal.pop()
      if (j) c.redoJournal.push(j)
    } else {
      const j = c.redoJournal.pop()
      if (j) c.journal.push(j)
    }
    c.db.close()
    c.db = next
    this.markChanged()
    this.emit()
    return { ok: true }
  }

  read<T>(fn: (db: LockerDb) => T): T {
    if (!this.cur) throw new Error('No file is open.')
    return fn(this.cur.db)
  }

  /**
   * For a step that waits for the disk part way through. The answer is false once the file
   * was closed, editing was taken over, a change was made here, or another version was
   * loaded since this was called: the step must then stop, not write over what happened.
   */
  private watch(c: Open): () => boolean {
    const { revision, changeCounter } = c
    return () =>
      this.stillEditing(c) && c.revision === revision && c.changeCounter === changeCounter
  }

  private stillEditing(c: Open): boolean {
    return this.cur === c && !this.closing && c.mode === 'edit'
  }

  private markChanged(): void {
    const c = this.cur
    if (!c) return
    c.revision++
    c.dirty = true
    c.changeCounter++
    if (this.saveTimer) this.timers.clearTimeout(this.saveTimer)
    this.saveTimer = this.timers.setTimeout(() => {
      this.saveTimer = null
      this.saveUnlessHeld()
    }, this.d.saveDelayMs ?? 2000)
  }

  /** Until then, saves made by the timers wait (afterWake). */
  private savesHeldUntil = 0

  private saveUnlessHeld(): void {
    if (this.d.now().getTime() < this.savesHeldUntil) return
    void this.save()
  }

  /**
   * The computer has woken from sleep. While it slept someone else may have taken
   * over and saved, and the sync service has not caught up yet, so this copy's lock
   * and file look unchanged: saving now would set the other person's work aside as
   * a sync copy (docs/audits/2026-10-20-stability-audit.md, finding 8). Saves wait,
   * then the lock and file are checked, then any changes are saved.
   */
  afterWake(holdMs = 60_000): void {
    const c = this.cur
    if (!c || c.mode !== 'edit') return
    this.savesHeldUntil = this.d.now().getTime() + holdMs
    this.timers.setTimeout(() => {
      this.savesHeldUntil = 0
      void this.tick().then(() => {
        const now = this.cur
        if (now && now.mode === 'edit' && now.dirty && !now.conflict) void this.save()
      })
    }, holdMs)
  }

  /**
   * Saves now if there is anything to save, and waits for it, for at most `maxWaitMs`.
   * False when it stopped waiting: a network share that stops answering must not
   * stop the app closing (docs/audits/2026-10-20-stability-audit.md, item 12).
   */
  async flush(maxWaitMs = Number.POSITIVE_INFINITY): Promise<boolean> {
    if (this.saveTimer) {
      this.timers.clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    const until = Date.now() + maxWaitMs
    while (this.cur?.saving) {
      if (Date.now() >= until) return false
      await new Promise((r) => setTimeout(r, 10))
    }
    if (!(this.cur?.dirty && this.cur.mode === 'edit' && !this.cur.conflict)) return true
    if (!Number.isFinite(maxWaitMs)) {
      await this.save()
      return true
    }
    let timer: Timer | undefined
    const gaveUp = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), Math.max(0, until - Date.now()))
    })
    const done = await Promise.race([this.save().then(() => true as const), gaveUp])
    clearTimeout(timer)
    return done
  }

  /** How long closing waits for a save before keeping the changes as a backup. */
  get saveWaitMs(): number {
    return this.d.saveWaitMs ?? 20_000
  }

  /**
   * Saves now, then keeps a named backup of the file as it stands, before a big change
   * such as the year rollover (SPEC.md 4.10). Returns a warning if only one copy was kept.
   */
  async keepNamedBackup(label: string): Promise<string | null> {
    const c = this.cur
    if (!c) throw new Error('No file is open.')
    if (c.mode !== 'edit' || c.conflict) throw new Error('This file is open read-only.')
    await this.flush()
    const warning = await this.backupBytes(c.db.export(), label)
    this.emit()
    return warning
  }

  /**
   * Keeps a backup on this computer and in the shared folder, this computer first: a
   * shared folder that has stopped answering must not hold up the copy that can be made.
   * Waits for the shared folder for at most `sharedWaitMs`. Returns a warning if only one
   * copy was kept, and throws if neither was.
   */
  private async backupBytes(
    bytes: Uint8Array,
    label?: string,
    sharedWaitMs = Number.POSITIVE_INFINITY
  ): Promise<string | null> {
    const c = this.cur
    if (!c) return null
    const b = await this.prepareBackup(c, bytes, label)
    const local = await this.backupFailure('this computer', b.write(b.localDir))
    const shared = await this.backupFailure(
      'shared folder',
      within(b.write(b.sharedDir), sharedWaitMs)
    )
    if (local && shared)
      throw new Error(
        `No backup could be written to the shared folder (${shared}) or this computer (${local}).`
      )
    c.lastBackupAt = b.at.toISOString()
    if (shared) return `A backup could not be written to the shared folder (${shared}).`
    if (local) return `A backup could not be written to this computer (${local}).`
    return null
  }

  /** failureOf for one copy of a backup, with a line in the log. */
  private backupFailure(
    where: 'this computer' | 'shared folder',
    work: Promise<unknown>
  ): Promise<string | null> {
    return failureOf(work, (error) =>
      this.note('warn', 'backup failed', {
        where,
        code: errorCode(error) === NO_ANSWER ? NO_ANSWER : (errorFacts(error).code ?? 'none')
      })
    )
  }

  /** Everything both copies of a backup need, worked out before anything is waited for. */
  private async prepareBackup(c: Open, bytes: Uint8Array, label?: string) {
    const base = baseName(basename(c.path))
    const at = this.d.now()
    const policy = this.d.backupPolicy ?? backupPolicyFor(c.db)
    const localDir = this.localBackupDir()
    const sharedDir = sharedBackupDir(c.path)
    // Compressed once for both copies (SPEC.md 6.5). If compressing ever fails, a
    // plain copy is kept instead: a backup must never stop a save (decision 12).
    let payload = bytes
    let compressed = false
    try {
      payload = await compressBackup(bytes)
      compressed = true
    } catch {
      // keep the plain bytes
    }
    const opts = {
      randomSuffix: this.d.randomSuffix,
      policy,
      compressed,
      ...(label ? { label } : {})
    }
    return {
      at,
      localDir,
      sharedDir,
      write: (dir: string) => writeBackup(this.d.fs, dir, base, payload, at, opts)
    }
  }

  /**
   * Keeps the unsaved changes as a backup on this computer, once for each set of changes.
   * Called as soon as saving at close has failed, before anyone is asked anything, so a
   * force-quit while the question is on screen loses nothing. True when they are kept
   * (or there are none).
   */
  async keepUnsavedChanges(): Promise<boolean> {
    const c = this.cur
    if (!c?.dirty || c.keptAtChange === c.changeCounter) return true
    const counter = c.changeCounter
    try {
      const bytes = c.db.export()
      const kept = this.prepareBackup(c, bytes, UNSAVED_AT_CLOSE).then((b) => b.write(b.localDir))
      const failure = await this.backupFailure('this computer', within(kept, this.saveWaitMs))
      // File calls stuck on a dead share can use up every worker thread, and then this
      // computer's own disk seems stuck too. A write without them still gets through.
      if (failure === NO_ANSWER) this.localBackupNow(c, bytes, UNSAVED_AT_CLOSE)
      else if (failure) return false
    } catch {
      return false
    }
    c.keptAtChange = counter
    c.lastBackupAt = this.d.now().toISOString()
    if (c.onlyInMemory && this.cur === c) {
      // The window said that no backup could be written. Now one has been.
      this.clearProblem('save_failed')
      this.emit()
    }
    return true
  }

  /**
   * After editing was taken over with no backup written, this window holds the only copy
   * of the last changes. A refusal while they still cannot be kept, else null: nothing may
   * replace that copy before then.
   */
  private async onlyCopyNotKept(): Promise<{ ok: false; message: string } | null> {
    if (!this.cur?.onlyInMemory || (await this.keepUnsavedChanges())) return null
    return {
      ok: false,
      message:
        'Your last changes are only in this window, and a backup of them still cannot be written. Free up some space on this computer first, then try again.'
    }
  }

  /** A backup on this computer written without waiting for anything. Throws if it cannot be. */
  private localBackupNow(c: Open, bytes: Uint8Array, label: string): string {
    const dir = this.localBackupDir()
    mkdirSync(dir, { recursive: true })
    const name = backupFileName(baseName(basename(c.path)), this.d.now(), label)
    writeFileSync(join(dir, name), gzipSync(bytes, { level: 1 }), { flag: 'wx' })
    return name
  }

  private localBackupDir(): string {
    const c = this.cur
    return join(this.d.localBackupRoot, safeFolderName(c ? getMeta(c.db, 'file_id') : null))
  }

  private async save(): Promise<void> {
    const c = this.cur
    if (!c || c.mode !== 'edit' || c.conflict) return
    if (c.saving) {
      c.saveAgain = true
      return
    }
    c.saving = true
    const counterAtStart = c.changeCounter
    const journalAtStart = c.journal.length
    this.emit()
    let partialBackupWarning: string | null = null
    try {
      const bytes = c.db.export()
      const out = await saveAtomically({
        fs: this.d.fs,
        path: c.path,
        bytes,
        expectedHash: c.hash,
        randomSuffix: this.d.randomSuffix,
        backupPrevious: async (prev) => {
          const hash = sha256(prev)
          if (hash === c.lastBackupHash) return
          // backupBytes keeps it for the open file: never for another one opened since.
          if (this.cur !== c) throw new Error('The file was closed.')
          partialBackupWarning = await this.backupBytes(prev)
          c.lastBackupHash = hash
        }
      })
      if (this.cur !== c) return
      if (out.kind === 'saved') {
        c.hash = out.hash
        c.mtimeMs = out.mtimeMs
        c.size = out.size
        c.lastSavedAt = this.d.now().toISOString()
        if (c.changeCounter === counterAtStart) c.dirty = false
        c.journal.splice(0, journalAtStart)
        this.clearProblem('save_failed')
        if (c.loggedSaveFailure !== null) this.note('info', 'saving works again')
        c.loggedSaveFailure = null
        const backupMessage = out.backupError ?? partialBackupWarning
        if (backupMessage) this.problem('backup_failed', `Saved, but ${lowerFirst(backupMessage)}`)
        else this.clearProblem('backup_failed')
      } else {
        await this.enterConflict(out.diskHash === null ? 'missing' : 'changed_on_disk')
      }
    } catch (error) {
      const facts = errorFacts(error)
      const key = JSON.stringify(facts)
      if (c.loggedSaveFailure !== key) this.note('warn', 'save failed', facts)
      c.loggedSaveFailure = key
      // Once editing has been taken over there is nothing to try again.
      if (this.cur !== c || c.mode !== 'edit') return
      const msg =
        error instanceof SaveFailedError
          ? saveFailedMessage(error)
          : `Saving failed: ${String(error)}`
      this.problem(
        'save_failed',
        `${msg} Your changes are still in the app and will be saved when this is fixed.`
      )
      this.saveTimer = this.timers.setTimeout(() => {
        this.saveTimer = null
        this.saveUnlessHeld()
      }, this.d.saveRetryMs ?? 10_000)
    } finally {
      if (this.cur === c) {
        c.saving = false
        if (c.saveAgain) {
          c.saveAgain = false
          if (c.dirty) void this.save()
        }
        this.emit()
      }
    }
  }

  // ------------------------------------------------------------- conflict

  private async enterConflict(reason: 'changed_on_disk' | 'missing'): Promise<void> {
    const c = this.cur
    if (!c) return
    this.note('warn', 'conflict entered', { reason })
    const { hash } = c
    let diskBytes: Uint8Array | null = null
    let theirs: LockerDb | null = null
    if (reason === 'changed_on_disk') {
      const r = await readDataFile(this.d.fs, c.path)
      if (r.ok) {
        diskBytes = r.bytes
        theirs = await LockerDb.fromBytes(r.bytes).catch(() => null)
      }
    }
    // Closed, taken over, or settled another way while the other version was being read.
    if (this.cur !== c || c.mode !== 'edit' || c.hash !== hash) {
      theirs?.close()
      return
    }
    c.conflict = {
      reason,
      copyName: null,
      mine: summarise(c.db),
      theirs: theirs ? summarise(theirs) : null,
      onlyMine: theirs ? historyOnlyIn(c.db, theirs) : [],
      onlyTheirs: theirs ? historyOnlyIn(theirs, c.db) : [],
      myChanges: c.journal.map((j, index) => ({
        index,
        action: j.action,
        at: j.at,
        canAdd: j.replay !== null
      })),
      diskBytes,
      diskHash: diskBytes ? sha256(diskBytes) : null
    }
    theirs?.close()
    this.emit()
  }

  /**
   * Settles a conflict. Whichever version is not kept is saved as a named backup
   * first, so nothing is ever thrown away (SPEC.md 6.4).
   */
  async resolveConflict(choice: 'keep_mine' | 'keep_theirs'): Promise<OpenResult> {
    const c = this.cur
    if (!c?.conflict || c.conflict.reason === 'copy')
      return { ok: false, message: 'There is no conflict to settle.' }
    const conflict = c.conflict
    const { revision } = c
    if (choice === 'keep_mine') {
      const unchanged = this.watch(c)
      if (conflict.diskBytes) {
        // An older app never writes over a newer app's file: what only the newer one
        // keeps would be lost.
        if (await isNewerFile(conflict.diskBytes))
          return { ok: false, message: NEWER_CONFLICT_MESSAGE }
        const who = conflict.theirs?.lastChange?.operator ?? 'someone else'
        await this.backupBytes(conflict.diskBytes, `other version from ${who}`)
      }
      if (!unchanged() || c.conflict !== conflict)
        return {
          ok: false,
          message: 'The file changed while this was happening. Your version was not saved over it.'
        }
      // null when the file vanished: the save then writes it back as a new file.
      c.hash = conflict.diskHash
      c.conflict = null
      appendAudit(c.db, this.ctx(), {
        action: 'conflict.kept_mine',
        entity: 'file',
        reason: 'Kept this computer’s version'
      })
      this.markChanged()
      await this.flush()
      if (c.conflict || c.dirty)
        return {
          ok: false,
          message: 'The file could not be written. Your version is still open here.'
        }
    } else {
      if (!conflict.diskBytes) return { ok: false, message: 'There is no other version to keep.' }
      await this.backupBytes(c.db.export(), `my unsaved changes`)
      // Allowed when open for viewing only, so this asks only whether it is the same version.
      const same =
        this.cur === c && !this.closing && c.conflict === conflict && c.revision === revision
      if (!same || (await this.replaceInMemory(conflict.diskBytes)) === 'changed')
        return {
          ok: false,
          message: 'The file changed while this was happening. Nothing was replaced.'
        }
      c.conflict = null
    }
    this.emit()
    return { ok: true }
  }

  /**
   * Keeps the other version and adds the chosen changes made here since the last
   * save, one by one, each in its own transaction. A change that no longer fits the
   * other version (for example the locker is now taken) is skipped and reported.
   * This computer's whole version is kept as a named backup first.
   */
  async mergeConflict(
    picks: readonly number[],
    replay: ReplayFn
  ): Promise<
    | { ok: true; added: number; skipped: { action: string; message: string }[] }
    | { ok: false; message: string }
  > {
    const c = this.cur
    if (!c?.conflict || c.conflict.reason !== 'changed_on_disk' || !c.conflict.diskBytes)
      return { ok: false, message: 'There is no other version to add changes to.' }
    const conflict = c.conflict
    const diskBytes = c.conflict.diskBytes
    const chosen = [...new Set(picks)]
      .sort((a, b) => a - b)
      .map((i) => c.journal[i])
      .filter((j): j is JournalEntry => j !== undefined && j.replay !== null)
    const stopped = {
      ok: false,
      message: 'The file changed while this was happening. Nothing was added.'
    } as const
    const unchanged = this.watch(c)
    await this.backupBytes(c.db.export(), 'my unsaved changes')
    if (!unchanged() || c.conflict !== conflict) return stopped
    const loaded = await this.replaceInMemory(diskBytes)
    if (loaded === 'changed') return stopped
    c.conflict = null
    if (loaded === 'newer') {
      this.emit()
      return { ok: false, message: NEWER_FILE_MESSAGE }
    }
    if (!this.stillEditing(c)) {
      this.emit()
      return stopped
    }
    const ctx = this.ctx()
    let added = 0
    const skipped: { action: string; message: string }[] = []
    for (const j of chosen) {
      try {
        c.db.transaction(() => {
          replay(c.db, ctx, j.replay!)
          appendAudit(c.db, ctx, {
            action: j.action,
            entity: 'file',
            reason: 'Added from this computer’s version after a conflict'
          })
        })
        added++
      } catch (error) {
        skipped.push({
          action: j.action,
          message: error instanceof Error ? error.message : String(error)
        })
      }
    }
    c.journal = []
    c.redoJournal = []
    appendAudit(c.db, ctx, {
      action: 'conflict.merged',
      entity: 'file',
      after: { added, skipped: skipped.length }
    })
    this.markChanged()
    await this.flush()
    this.emit()
    return { ok: true, added, skipped }
  }

  /**
   * Puts a version from disk or a backup in place of the one in memory. "newer" when
   * it was made by a newer version of the app: it is then open for viewing only,
   * and this computer's lock is given back, so older code never writes to it
   * (docs/audits/2026-10-20-stability-audit.md, item 13). "changed" when the version in
   * memory was changed or replaced while this one was being read: nothing is done.
   */
  private async replaceInMemory(bytes: Uint8Array): Promise<'replaced' | 'newer' | 'changed'> {
    const c = this.cur
    if (!c) return 'changed'
    const { revision } = c
    const next = await readyDb(bytes)
    if (this.cur !== c || c.revision !== revision) {
      next.close()
      return 'changed'
    }
    const schema = schemaState(next)
    this.swapIn(c, next)
    c.hash = sha256(bytes)
    c.size = bytes.byteLength
    c.dirty = false
    c.onlyInMemory = false
    try {
      c.mtimeMs = (await this.d.fs.stat(c.path)).mtimeMs
    } catch {
      // ignore
    }
    if (schema.kind !== 'newer') return 'replaced'
    if (this.saveTimer) this.timers.clearTimeout(this.saveTimer)
    this.saveTimer = null
    await releaseLock(this.lockDeps()).catch(() => undefined)
    c.mode = 'read_only'
    c.readOnly = {
      reason: 'newer_version',
      holder: null,
      canTakeOver: false,
      canStartEditing: false
    }
    return 'newer'
  }

  /** Makes a fully prepared version the one in memory. */
  private swapIn(c: Open, next: LockerDb): void {
    c.db.close()
    c.db = next
    c.revision++
    // A version from disk or a backup: earlier undo steps no longer apply to it.
    c.undo = []
    c.redo = []
    c.journal = []
    c.redoJournal = []
  }

  // --------------------------------------------------------- sync copies

  /** How an ignored copy is remembered: its name, size and modified time. */
  private async copyKey(path: string, name: string): Promise<string | null> {
    try {
      const s = await this.d.fs.stat(path)
      return `${name}|${s.size}|${Math.round(s.mtimeMs)}`
    } catch {
      return null
    }
  }

  /** The key to remember when the operator says a copy is not a copy. */
  async ignoreKey(copyName: string): Promise<string | null> {
    const c = this.cur
    if (!c) return null
    return this.copyKey(join(dirname(c.path), copyName), copyName)
  }

  async compareCopy(copyName: string): Promise<OpenResult> {
    const c = this.cur
    if (!c || !c.conflictCopies.includes(copyName))
      return { ok: false, message: 'That copy is no longer there.' }
    const r = await readDataFile(this.d.fs, join(dirname(c.path), copyName))
    if (!r.ok) return { ok: false, message: readProblemMessage(r.problem) }
    const theirs = await LockerDb.fromBytes(r.bytes).catch(() => null)
    if (!theirs) return { ok: false, message: readProblemMessage('not_a_data_file') }
    c.conflict = {
      reason: 'copy',
      copyName,
      mine: summarise(c.db),
      theirs: summarise(theirs),
      onlyMine: historyOnlyIn(c.db, theirs),
      onlyTheirs: historyOnlyIn(theirs, c.db),
      myChanges: [],
      diskBytes: r.bytes,
      diskHash: r.hash
    }
    theirs.close()
    this.emit()
    return { ok: true }
  }

  closeComparison(): void {
    if (this.cur?.conflict?.reason === 'copy') {
      this.cur.conflict = null
      this.emit()
    }
  }

  /**
   * keep_current: the copy goes into the backups folder and is removed.
   * use_copy: the current file goes into the backups folder and the copy replaces it.
   * Either way both versions survive as backups.
   */
  async resolveCopy(copyName: string, choice: 'keep_current' | 'use_copy'): Promise<OpenResult> {
    const c = this.cur
    if (!c) return { ok: false, message: 'No file is open.' }
    if (c.mode !== 'edit')
      return { ok: false, message: 'Only the person editing can sort out copies.' }
    if (!c.conflictCopies.includes(copyName))
      return { ok: false, message: 'That copy is no longer there.' }
    const copyPath = join(dirname(c.path), copyName)
    const r = await readDataFile(this.d.fs, copyPath)
    if (!r.ok) return { ok: false, message: readProblemMessage(r.problem) }
    await this.flush()
    if (c.conflict && c.conflict.reason !== 'copy')
      return { ok: false, message: 'Sort out the conflict first.' }
    const unchanged = this.watch(c)
    const stopped: OpenResult = {
      ok: false,
      message: 'The file changed while this was happening. The copy is still there.'
    }
    let fromNewerApp = false
    if (choice === 'keep_current') {
      await this.backupBytes(r.bytes, `copy ${baseName(copyName)}`)
      if (!unchanged()) return stopped
      appendAudit(c.db, this.ctx(), { action: 'copy.set_aside', entity: 'file', reason: copyName })
    } else {
      await this.backupBytes(c.db.export(), `replaced by ${baseName(copyName)}`)
      if (!unchanged()) return stopped
      const out = await saveAtomically({
        fs: this.d.fs,
        path: c.path,
        bytes: r.bytes,
        expectedHash: c.hash,
        randomSuffix: this.d.randomSuffix
      })
      if (out.kind !== 'saved')
        return {
          ok: false,
          message: 'The file changed while this was happening. Nothing was replaced.'
        }
      // The copy is now the file on disk. A change made here meanwhile is not thrown away:
      // the two versions are put side by side, as for any other change on disk.
      const loaded = unchanged() ? await this.replaceInMemory(r.bytes) : 'changed'
      if (loaded === 'changed') {
        if (this.stillEditing(c) && !c.saving) await this.enterConflict('changed_on_disk')
        return stopped
      }
      fromNewerApp = loaded === 'newer'
      if (!fromNewerApp && !this.stillEditing(c)) return stopped
      if (!fromNewerApp)
        appendAudit(c.db, this.ctx(), { action: 'copy.used', entity: 'file', reason: copyName })
    }
    try {
      await this.d.fs.unlink(copyPath)
    } catch {
      // It is backed up; if the sync service brings it back the operator can ignore it.
    }
    c.conflict = null
    c.conflictCopies = c.conflictCopies.filter((n) => n !== copyName)
    // A newer app's file is open for viewing only, so there is nothing to record or save.
    if (!fromNewerApp) {
      this.markChanged()
      await this.flush()
    }
    this.emit()
    return { ok: true }
  }

  // ---------------------------------------------------------- edit lock

  async takeOver(): Promise<OpenResult> {
    const c = this.cur
    if (!c?.readOnly?.canTakeOver)
      return { ok: false, message: 'Editing cannot be taken over right now.' }
    const notKept = await this.onlyCopyNotKept()
    if (notKept) return notKept
    const previous = c.readOnly.holder
    // The file is read before the lock is taken, and the lock given back if anything
    // after fails: a failed takeover used to leave a lock nobody refreshed (item 14).
    const r = await readDataFile(this.d.fs, c.path)
    if (!r.ok) return { ok: false, message: readProblemMessage(r.problem) }
    try {
      await takeOverLock(this.lockDeps())
      this.note('info', 'edit lock taken over')
    } catch (error) {
      this.note('warn', 'edit lock failed', errorFacts(error))
      return {
        ok: false,
        message:
          'The edit lock could not be written beside the file, so editing was not taken over.'
      }
    }
    try {
      const loaded = await this.replaceInMemory(r.bytes)
      // The version that conflict was about is no longer the one open here.
      if (loaded !== 'changed') c.conflict = null
      if (loaded === 'newer') {
        this.emit()
        return { ok: false, message: NEWER_FILE_MESSAGE }
      }
      if (loaded === 'changed' || this.cur !== c || this.closing) {
        await this.giveBackLock(c)
        return {
          ok: false,
          message:
            'The file changed while this was happening, so editing was not taken over. Try again.'
        }
      }
    } catch {
      await releaseLock(this.lockDeps()).catch(() => undefined)
      return { ok: false, message: readProblemMessage('not_a_data_file') }
    }
    c.mode = 'edit'
    c.readOnly = null
    this.write(
      {
        action: 'lock.taken_over',
        entity: 'file',
        before: previous,
        reason: previous
          ? `Took over from ${previous.operator} on ${previous.computer}`
          : 'Took over a damaged lock'
      },
      () => undefined
    )
    await this.flush()
    return { ok: true }
  }

  /** When the other editor has finished: reopen this file for editing. */
  async startEditing(): Promise<OpenResult> {
    const c = this.cur
    if (!c?.readOnly?.canStartEditing)
      return { ok: false, message: 'Someone else is still editing.' }
    // open() first makes sure that changes held only in this window are kept.
    return this.open(c.path)
  }

  // -------------------------------------------------------- ticking

  private startTicking(): void {
    this.stopTicking()
    const c = this.cur
    if (!c) return
    const ms = c.mode === 'edit' ? (this.d.heartbeatMs ?? HEARTBEAT_MS) : (this.d.pollMs ?? 5000)
    this.tickTimer = this.timers.setTimeout(() => {
      void this.tick().finally(() => {
        if (this.cur === c) this.startTicking()
      })
    }, ms)
  }

  private stopTicking(): void {
    if (this.tickTimer) this.timers.clearTimeout(this.tickTimer)
    this.tickTimer = null
  }

  /** Exposed for tests; runs one heartbeat (editing) or one poll (read-only). */
  async tick(): Promise<void> {
    const c = this.cur
    if (!c) return
    if (c.mode === 'edit') await this.editTick(c)
    else await this.readOnlyTick(c)
  }

  private async diskChanged(
    c: Open
  ): Promise<{ changed: boolean; bytes?: Uint8Array; missing?: boolean }> {
    let s: { size: number; mtimeMs: number }
    try {
      s = await this.d.fs.stat(c.path)
    } catch (error) {
      return errorCode(error) === 'ENOENT' ? { changed: true, missing: true } : { changed: false }
    }
    if (s.size === c.size && s.mtimeMs === c.mtimeMs) return { changed: false }
    const r = await readDataFile(this.d.fs, c.path)
    if (!r.ok) return { changed: false } // mid-sync; look again next time
    if (r.hash === c.hash) {
      c.mtimeMs = r.mtimeMs
      return { changed: false }
    }
    return { changed: true, bytes: r.bytes }
  }

  private async editTick(c: Open): Promise<void> {
    try {
      const hb = await heartbeat(this.lockDeps())
      if (this.cur !== c) {
        // The file was closed while a slow share was still answering: the lock may just
        // have been written again for nobody.
        await this.giveBackLock(c)
        return
      }
      if (hb.result === 'lost') {
        this.note('warn', 'edit lock lost', { unsaved: c.dirty })
        // Someone took over. Nothing more can be changed here from this moment.
        c.mode = 'read_only'
        c.readOnly = {
          reason: 'lost_lock',
          holder: hb.info ? holderView(hb.info) : null,
          canTakeOver: false,
          canStartEditing: false
        }
        if (this.saveTimer) this.timers.clearTimeout(this.saveTimer)
        this.saveTimer = null
        // Keep anything unsaved as a backup, then follow them. With no backup at all, the
        // changes exist only here, so this version stays until the file is closed.
        if (c.dirty) {
          c.onlyInMemory = true
          try {
            await this.backupBytes(
              c.db.export(),
              'unsaved changes when editing was taken over',
              this.saveWaitMs
            )
          } catch {
            if (this.cur !== c) return
            this.problem('save_failed', ONLY_IN_MEMORY_MESSAGE)
            this.emit()
            return
          }
          if (this.cur !== c) return
          c.onlyInMemory = false
          c.dirty = false
        }
        const r = await readDataFile(this.d.fs, c.path)
        if (this.cur !== c) return
        // Following them settles a conflict about the version that was open here.
        if (r.ok && (await this.replaceInMemory(r.bytes)) !== 'changed') c.conflict = null
        this.emit()
        return
      }
      this.clearProblem('lock_failed')
    } catch (error) {
      if (this.cur !== c) return
      if (!c.problems.some((p) => p.kind === 'lock_failed'))
        this.note('warn', 'edit lock could not be refreshed', errorFacts(error))
      this.problem(
        'lock_failed',
        'Could not refresh the edit lock beside the file. Others may not see that you are editing.'
      )
    }
    if (!c.saving && !c.conflict) {
      const d = await this.diskChanged(c)
      // A slow answer about a file closed meanwhile says nothing about the one open now.
      if (this.cur !== c) return
      if (d.changed) await this.enterConflict(d.missing ? 'missing' : 'changed_on_disk')
    }
    // A sync service can make a copy while the file is open, when two people edited at
    // once; it used to be noticed only at the next open (finding 8).
    if (this.cur === c) await this.scanSiblings()
    this.emit()
  }

  private mayEditNow(c: Open): boolean {
    try {
      return this.d.mayEdit?.(c.db) ?? true
    } catch {
      return false
    }
  }

  private async readOnlyTick(c: Open): Promise<void> {
    // Changes that are only in memory are never replaced by the version on disk.
    const held = c.onlyInMemory && c.dirty
    const { revision } = c
    const d = held ? { changed: false } : await this.diskChanged(c)
    // Editing may have been taken over here while the disk was answering.
    if (this.cur !== c || c.mode !== 'read_only' || c.revision !== revision) return
    if (d.changed && d.bytes) await this.replaceInMemory(d.bytes)
    if (this.cur === c) await this.scanSiblings()
    // A colleague's copy may have put the school's key into the file. From here the
    // file is treated like any other one open read-only, and the lock check below says
    // whether this computer can start editing.
    if (c.readOnly?.reason === 'unregistered' && d.changed && this.mayEditNow(c)) {
      c.readOnly = { reason: 'locked', holder: null, canTakeOver: false, canStartEditing: false }
    }
    if (
      c.readOnly &&
      (c.readOnly.reason === 'locked' ||
        c.readOnly.reason === 'stale_lock' ||
        c.readOnly.reason === 'lost_lock')
    ) {
      const lock = await readLock(this.d.fs, lockPathFor(c.path))
      if (this.cur !== c || c.mode !== 'read_only') return
      this.lockSeen = observeLock(this.lockSeen, lock, this.d.now().getTime())
      const deps = this.lockDeps()
      const cls = classifyLock(
        lock,
        this.me.sessionId,
        this.d.now(),
        STALE_AFTER_MS,
        { operator: deps.me.operator, computer: deps.me.computer, processAlive: deps.processAlive },
        this.lockSeen
      )
      c.readOnly = {
        ...c.readOnly,
        reason:
          cls === 'stale'
            ? 'stale_lock'
            : c.readOnly.reason === 'lost_lock'
              ? 'lost_lock'
              : 'locked',
        holder: lock.kind === 'ok' ? holderView(lock.info) : c.readOnly.holder,
        canTakeOver: cls === 'stale',
        canStartEditing: cls === 'free'
      }
    }
    this.emit()
  }

  // -------------------------------------------------------------- backups

  async listAllBackups(): Promise<BackupView[]> {
    const c = this.cur
    if (!c) return []
    const base = baseName(basename(c.path))
    const shared = await listBackups(this.d.fs, sharedBackupDir(c.path), base).catch(() => [])
    const local = await listBackups(this.d.fs, this.localBackupDir(), base).catch(() => [])
    const view =
      (source: BackupView['source']) =>
      (e: { name: string; at: Date; label: string | null; size: number }) => ({
        source,
        name: e.name,
        at: e.at.toISOString(),
        label: e.label,
        size: e.size
      })
    return [...shared.map(view('shared')), ...local.map(view('this_computer'))].sort((a, b) =>
      b.at.localeCompare(a.at)
    )
  }

  private backupPath(b: { source: BackupView['source']; name: string }): string {
    const c = this.cur
    if (!c) throw new Error('No file is open.')
    if (b.name.includes('/') || b.name.includes('\\') || b.name.startsWith('.'))
      throw new Error('Bad backup name.')
    return join(b.source === 'shared' ? sharedBackupDir(c.path) : this.localBackupDir(), b.name)
  }

  /** Opens a backup as a database for reading. The caller closes it. */
  async loadBackup(b: { source: BackupView['source']; name: string }): Promise<LockerDb | null> {
    const r = await readBackupFile(this.d.fs, this.backupPath(b))
    if (!r.ok) return null
    const db = await LockerDb.fromBytes(r.bytes).catch(() => null)
    if (db && schemaState(db).kind === 'older') migrate(db)
    return db
  }

  async previewBackup(b: {
    source: BackupView['source']
    name: string
  }): Promise<BackupPreview | { error: string }> {
    const c = this.cur
    if (!c) return { error: 'No file is open.' }
    const all = await this.listAllBackups()
    const entry = all.find((x) => x.source === b.source && x.name === b.name)
    if (!entry) return { error: 'That backup is no longer there.' }
    const r = await readBackupFile(this.d.fs, this.backupPath(b))
    if (!r.ok) return { error: readProblemMessage(r.problem) }
    const old = await LockerDb.fromBytes(r.bytes).catch(() => null)
    if (!old) return { error: readProblemMessage('not_a_data_file') }
    const preview: BackupPreview = {
      backup: entry,
      backupSummary: summarise(old),
      currentSummary: summarise(c.db),
      undone: historyOnlyIn(c.db, old)
    }
    old.close()
    return preview
  }

  /**
   * Restores a backup as the current file. The current version is kept as a
   * named backup first (SPEC.md 4.12). The restore itself goes in the history.
   */
  async restoreBackup(b: { source: BackupView['source']; name: string }): Promise<OpenResult> {
    const c = this.cur
    if (!c) return { ok: false, message: 'No file is open.' }
    if (c.mode !== 'edit')
      return { ok: false, message: 'Only the person editing can restore a backup.' }
    const r = await readBackupFile(this.d.fs, this.backupPath(b))
    if (!r.ok) return { ok: false, message: readProblemMessage(r.problem) }
    const candidate = await LockerDb.fromBytes(r.bytes).catch(() => null)
    if (!candidate || candidate.integrityProblems().length > 0) {
      candidate?.close()
      return { ok: false, message: 'That backup is damaged. Try another one.' }
    }
    const state = schemaState(candidate)
    candidate.close()
    if (state.kind === 'newer')
      return { ok: false, message: 'That backup was made by a newer version of the app.' }
    await this.flush()
    if (c.conflict) return { ok: false, message: 'Sort out the conflict first.' }
    const unchanged = this.watch(c)
    const currentBytes = c.db.export()
    await this.backupBytes(currentBytes, `before restoring ${backupStem(b.name)}`)
    // The restored version is finished before anything is replaced, so a restore that
    // fails part way leaves memory and the file on disk as they were.
    const action = 'file.restored'
    const ctx = this.ctx()
    let next: LockerDb | null = null
    let beforeEntry: Uint8Array
    try {
      next = await readyDb(r.bytes)
      await this.carryInto(next, currentBytes)
      beforeEntry = next.export()
      appendAudit(next, ctx, { action, entity: 'file', reason: `Restored backup ${b.name}` })
    } catch (error) {
      next?.close()
      this.note('warn', 'restore failed', errorFacts(error))
      return {
        ok: false,
        message:
          'That backup could not be restored. Your file has not been changed. Try another one.'
      }
    }
    if (!unchanged() || c.conflict) {
      next.close()
      return {
        ok: false,
        message: 'The file changed while this was happening. Nothing was restored.'
      }
    }
    // c.hash still names the version on disk as last seen, so a version someone else has
    // saved since is found as a conflict instead of being written over.
    this.swapIn(c, next)
    this.pushUndo(c, { bytes: beforeEntry, action })
    c.journal.push({ action, at: ctx.now().toISOString(), replay: null })
    this.markChanged()
    this.emit()
    await this.flush()
    return { ok: true }
  }

  /**
   * The restored version keeps today's PIN and every history and reveal line written
   * since it was made, as undo does (carryForward.ts).
   */
  private async carryInto(next: LockerDb, currentBytes: Uint8Array): Promise<void> {
    const current = await LockerDb.fromBytes(currentBytes)
    try {
      next.run('PRAGMA foreign_keys = OFF')
      next.transaction(() => {
        carryAppendOnly(current, next)
        keepPrivacy(current, next)
      })
      next.run('PRAGMA foreign_keys = ON')
    } finally {
      current.close()
    }
  }

  // ------------------------------------------------------------ shutdown

  /**
   * Windows is shutting down or logging off, and the app gets no quit events and a few
   * seconds at most (docs/audits/2026-10-20-stability-audit.md, finding 7). Everything
   * here is synchronous. Unsaved changes are kept as a backup on this computer first,
   * then saved to the file if it has not changed on disk; the lock is released either
   * way. Returns whether anything was left unsaved, and the backup's name.
   */
  emergencyStop(): { unsaved: boolean; backup: string | null; path: string | null } {
    const c = this.cur
    if (!c || (c.mode !== 'edit' && !c.onlyInMemory))
      return { unsaved: false, backup: null, path: null }
    let backup: string | null = null
    let unsaved = c.dirty
    if (c.dirty) {
      let bytes: Uint8Array | null = null
      try {
        bytes = c.db.export()
      } catch {
        // nothing more can be done in the time left
      }
      if (bytes) {
        try {
          backup = this.localBackupNow(c, bytes, 'unsaved changes at shutdown')
        } catch {
          // the save below may still work
        }
        if (c.mode === 'edit' && !c.conflict && this.saveNowSync(c, bytes)) unsaved = false
      }
    }
    try {
      const lockPath = lockPathFor(c.path)
      const info = JSON.parse(readFileSync(lockPath, 'utf8')) as { sessionId?: unknown }
      if (info.sessionId === this.me.sessionId) unlinkSync(lockPath)
    } catch {
      // a lock left behind is freed by this person's next start (classifyLock)
    }
    return { unsaved, backup, path: c.path }
  }

  /** A save with no waiting, for shutdown: only if the file on disk is still ours. */
  private saveNowSync(c: Open, bytes: Uint8Array): boolean {
    const tmp = `${c.path}.tmp-${this.d.randomSuffix()}`
    try {
      const disk = existsSync(c.path) ? new Uint8Array(readFileSync(c.path)) : null
      if ((disk === null ? null : sha256(disk)) !== c.hash) return false
      const fd = openSync(tmp, 'wx')
      try {
        writeSync(fd, bytes)
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
      renameSync(tmp, c.path)
      c.hash = sha256(bytes)
      c.dirty = false
      return true
    } catch {
      try {
        unlinkSync(tmp)
      } catch {
        // tidied with other leftovers after a day
      }
      return false
    }
  }

  // ---------------------------------------------------------------- close

  /** Set while the file is closing, so a second request waits for the first. */
  private closing: Promise<string | null> | null = null

  /**
   * Saves, releases the lock and closes. Whenever the changes cannot be saved (an
   * unresolved conflict, a failed save, a change found on disk at the last moment, or
   * a sync-copy comparison still open), this computer's version is kept as a named
   * backup first, and a warning is returned and passed to `onCloseWarning`.
   */
  close(): Promise<string | null> {
    if (!this.cur) return Promise.resolve(null)
    this.closing ??= this.closeNow(this.cur).finally(() => {
      this.closing = null
    })
    return this.closing
  }

  /**
   * One try at saving, then the backup on this computer, then everything that needs the
   * shared folder again (its backup, the edit lock) within one time limit between them.
   * When a try at saving has already failed (readyToClose), the second try shares that
   * limit too, and may use only half of it, so a stuck save leaves time for the lock.
   */
  private async closeNow(c: Open): Promise<string | null> {
    this.stopTicking()
    let warning: string | null = null
    const limit = this.saveWaitMs
    const triedBefore = c.dirty && c.keptAtChange === c.changeCounter
    let until = Date.now() + limit
    try {
      if (c.mode === 'edit' && !c.conflict)
        await this.flush(triedBefore ? limit / 2 : limit).catch(() => undefined)
      let sharedBackup: Promise<string | null> = Promise.resolve(null)
      const unsaved = c.dirty
      const kept = await this.keepUnsavedChanges()
      if (!triedBefore) until = Date.now() + limit
      const left = (): number => Math.max(0, until - Date.now())
      if (unsaved) {
        sharedBackup = this.backupFailure(
          'shared folder',
          within(
            this.prepareBackup(c, c.db.export(), UNSAVED_AT_CLOSE).then((b) =>
              b.write(b.sharedDir)
            ),
            left()
          )
        )
      }
      // At the same time, so a stuck backup does not use up the time for the lock.
      const lock =
        c.mode === 'edit'
          ? failureOf(within(this.giveBackLock(c), left()), () =>
              this.note('warn', 'edit lock not given back in time')
            )
          : null
      const shared = await sharedBackup
      await lock
      if (unsaved) {
        const partial = !kept
          ? 'a backup could not be written to this computer.'
          : shared
            ? `a backup could not be written to the shared folder (${shared}).`
            : null
        const where =
          !kept && shared
            ? 'No backup of them could be written either.'
            : partial
              ? `They were kept as a backup named "${UNSAVED_AT_CLOSE}", but ${partial}`
              : `They were kept as a backup named "${UNSAVED_AT_CLOSE}". Open Backups to get them back.`
        warning = `Your last changes could not be saved to the school’s file. ${where}`
      }
    } finally {
      if (this.saveTimer) this.timers.clearTimeout(this.saveTimer)
      this.saveTimer = null
      c.db.close()
      this.cur = null
      this.emit()
    }
    if (warning) this.d.onCloseWarning?.(warning)
    return warning
  }

  /**
   * Gives back the edit lock of a file that is closing or closed. On a slow share this
   * can finish long after the file was closed, and by then it may be open here again
   * under the same session, with a lock that looks the same: that one must stay.
   */
  private async giveBackLock(c: Open): Promise<void> {
    const openAgain = (): boolean =>
      this.cur !== null && this.cur !== c && this.cur.path.toLowerCase() === c.path.toLowerCase()
    await releaseLock({ ...this.lockDeps(c.path), mayRemove: () => !openAgain() }).catch(
      () => undefined
    )
    // A removal already on its way when the file was opened again may have taken the new
    // lock with it. The heartbeat writes a missing lock again, so run one now.
    if (openAgain() && this.cur?.mode === 'edit') await this.tick()
  }
}

/** What failureOf reports when `within` stopped waiting. */
const NO_ANSWER = 'no answer'

/** Waits for `work` for at most `ms`, then rejects. The work itself cannot be stopped. */
async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  if (!Number.isFinite(ms)) return work
  let timer: Timer | undefined
  const gaveUp = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error('No answer in time.'), { code: NO_ANSWER })),
      ms
    )
  })
  try {
    return await Promise.race([work, gaveUp])
  } finally {
    clearTimeout(timer)
  }
}

/** Null when `work` finished, else a short reason: its error code, or "error". */
async function failureOf(
  work: Promise<unknown>,
  onFailure?: (error: unknown) => void
): Promise<string | null> {
  try {
    await work
    return null
  } catch (error) {
    onFailure?.(error)
    return errorCode(error) ?? 'error'
  }
}

/** A version from disk or a backup, checked and brought up to date in memory. */
async function readyDb(bytes: Uint8Array): Promise<LockerDb> {
  const next = await LockerDb.fromBytes(bytes)
  try {
    const older = schemaState(next).kind === 'older'
    await repairSchemaObjects(next)
    if (older) {
      migrate(next)
      await repairSchemaObjects(next)
    }
    return next
  } catch (error) {
    next.close()
    throw error
  }
}

/** Whether these bytes are a data file made by a newer version of the app. */
async function isNewerFile(bytes: Uint8Array): Promise<boolean> {
  const db = await LockerDb.fromBytes(bytes).catch(() => null)
  if (!db) return false
  try {
    return schemaState(db).kind === 'newer'
  } finally {
    db.close()
  }
}

function holderView(info: LockInfo) {
  return {
    operator: info.operator,
    computer: info.computer,
    startedAt: info.startedAt,
    heartbeatAt: info.heartbeatAt
  }
}

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The file id names this computer's backup folder. It comes from the file, so only the
 * form the app makes (a UUID from `newId`) is used as it is; anything else is hashed.
 */
function safeFolderName(id: string | null | undefined): string {
  if (!id) return 'unknown'
  if (FILE_ID.test(id)) return id
  return `other-${sha256(new TextEncoder().encode(id)).slice(0, 32)}`
}

function lowerFirst(s: string): string {
  return s.length > 0 ? s[0]!.toLowerCase() + s.slice(1) : s
}

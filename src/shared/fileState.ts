// What the renderer knows about the open data file. Sent from main on every change.

export interface FileSummaryView {
  fileId: string | null
  schoolName: string
  demo: boolean
  /** A practice copy of a school's file (SPEC.md 10): it never saves back. */
  practice: boolean
  /** A practice copy made on a computer that was not editing: it holds no codes. */
  practiceNoCodes: boolean
  schemaVersion: number
  counts: {
    students: number
    lockers: number
    currentAssignments: number
    locks: number
    historyEntries: number
  }
  lastChange: { at: string; operator: string; machine: string; action: string } | null
}

export interface HistoryLineView {
  id: string
  at: string
  operator: string
  machine: string
  action: string
  entity: string
}

export interface LockHolderView {
  operator: string
  computer: string
  startedAt: string
  heartbeatAt: string
}

export type ReadOnlyReason =
  /** Someone else is editing. */
  | 'locked'
  /** Someone else's lock has gone quiet for over 10 minutes. */
  | 'stale_lock'
  /** The file was made by a newer version of the app. */
  | 'newer_version'
  /** Someone took over editing from this computer. */
  | 'lost_lock'
  /** This copy of the app is not registered: it may look but not change anything. */
  | 'unregistered'

export interface ReadOnlyView {
  reason: ReadOnlyReason
  holder: LockHolderView | null
  canTakeOver: boolean
  /** The other editor has finished; this computer may start editing. */
  canStartEditing: boolean
}

export interface ConflictView {
  /** changed_on_disk: someone saved over us. missing: the file vanished. copy: comparing with a sync copy. */
  reason: 'changed_on_disk' | 'missing' | 'copy'
  copyName: string | null
  mine: FileSummaryView
  theirs: FileSummaryView | null
  onlyMine: HistoryLineView[]
  onlyTheirs: HistoryLineView[]
  /** Changes made here since the last save, which can be added to the other version. */
  myChanges: { index: number; action: string; at: string; canAdd: boolean }[]
}

export interface FileProblemView {
  kind: 'backup_failed' | 'save_failed' | 'lock_failed' | 'tidy_failed'
  message: string
  at: string
}

export type FileState =
  | { status: 'closed' }
  | {
      status: 'open'
      path: string
      fileName: string
      folder: string
      mode: 'edit' | 'read_only'
      readOnly: ReadOnlyView | null
      summary: FileSummaryView
      dirty: boolean
      /**
       * Editing was taken over from this computer and no backup of its last changes could
       * be written: they are only in this window, and saved nowhere.
       */
      unsavedOnlyHere: boolean
      saving: boolean
      lastSavedAt: string | null
      lastBackupAt: string | null
      problems: FileProblemView[]
      conflict: ConflictView | null
      conflictCopies: string[]
      locationWarning: string | null
      openedAt: string
      /** Goes up on every change or reload, so views know to fetch again. */
      revision: number
      undo: {
        canUndo: boolean
        undoAction: string | null
        canRedo: boolean
        redoAction: string | null
      }
    }

export interface BackupView {
  source: 'shared' | 'this_computer'
  name: string
  at: string
  label: string | null
  size: number
}

export interface BackupPreview {
  backup: BackupView
  backupSummary: FileSummaryView
  currentSummary: FileSummaryView
  /** History in the current file that the backup does not have: what a restore undoes. */
  undone: HistoryLineView[]
}

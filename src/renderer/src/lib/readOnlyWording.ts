import type { ReadOnlyView } from '@shared/fileState'
import { brand } from '@shared/brand'
import { formatWhen } from './format'

/**
 * The text under the read-only banner's title. `unsavedOnlyHere` comes from the main
 * process (FileState): this window holds the only copy of the last changes made here.
 */
export function readOnlyDetail(ro: ReadOnlyView, unsavedOnlyHere: boolean): string {
  if (unsavedOnlyHere) {
    const next = ro.canStartEditing
      ? 'choose Start editing'
      : ro.canTakeOver
        ? 'choose Take over editing, if you are sure they are not working on it'
        : 'close the file'
    return `Your last changes are still open on this computer, but they have not been saved anywhere, not even as a backup. Free up some space on this computer, then ${next}. ${brand.name} will try again to keep your changes as a backup.`
  }
  if (ro.canStartEditing) return 'You can start editing now.'
  if (ro.canTakeOver)
    return `Their computer has not been heard from since ${formatWhen(ro.holder?.heartbeatAt)}. If you are sure they are not working on it, you can take over. Anything they had not saved stays on their computer as a backup.`
  if (ro.reason === 'lost_lock')
    return 'You can still look things up and print lists, but not show codes or print letters. Anything you had not saved was kept as a backup.'
  return 'You can look things up and print lists, but not change anything, show codes or print letters. Every code shown is recorded, and only the editing computer can record it. This updates by itself when they save.'
}

/** The bottom line's save status while the file is open read-only. */
export function readOnlyStatus(openedAt: string, unsavedOnlyHere: boolean): string {
  if (unsavedOnlyHere) return 'Your last changes are not saved anywhere'
  return `Up to date as of ${formatWhen(openedAt)}`
}

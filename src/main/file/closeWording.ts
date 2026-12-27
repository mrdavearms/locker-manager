/**
 * What the "not saved yet" question says under its heading, before the window closes or
 * the app quits. `kept`: the changes are already in a backup on this computer.
 * `takenOver`: another computer has taken over editing, so saving again cannot work.
 */
export function notSavedDetail(o: { kept: boolean; takenOver: boolean }): string {
  const why = o.takenOver
    ? 'Editing was taken over on another computer before your last changes were saved.'
    : 'Locker Manager could not save to the file just now. Another program, the sync service or the network may be holding it, or a version from another computer needs a decision first. Try again in a moment.'
  const kept = o.kept
    ? 'Your changes are already kept as a backup on this computer, named "unsaved changes at close". If you close anyway, you can get them back from Backups.'
    : 'A backup of your changes could not be written on this computer either. If you close anyway now, they may be lost. Free up some space on this computer, then choose Try again.'
  return `${why}\n\n${kept}`
}

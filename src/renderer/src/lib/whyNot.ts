/** Why the buttons that change the file are greyed, for the line beside them. */
export function changesLockedReason(state: {
  editingBy: string | null
  needsNewerApp: boolean
  inConflict: boolean
}): string {
  if (state.needsNewerApp) return 'You cannot make changes: this file needs a newer version.'
  if (state.inConflict)
    return 'You cannot make changes until the two versions of this file are sorted out.'
  if (state.editingBy)
    return `You cannot make changes while ${state.editingBy} is editing this file.`
  return 'You cannot make changes while this file is read-only.'
}

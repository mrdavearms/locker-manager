/** The items in a comma-separated field. */
export function parseList(text: string): string[] {
  return text
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
}

/**
 * What the field shows: what was typed while it still means the stored list, so a
 * comma or space just typed is not taken away.
 */
export function listText(typed: string, stored: readonly string[]): string {
  const meant = parseList(typed)
  const same = meant.length === stored.length && meant.every((x, i) => x === stored[i])
  return same ? typed : stored.join(', ')
}

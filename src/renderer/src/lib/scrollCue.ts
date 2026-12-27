// Whether a bank of lockers runs past the edge of its box, and which way.

export type ScrollCue = 'none' | 'left' | 'right' | 'both'

/** A zoomed window leaves part of a pixel at each end. */
const SLACK_PX = 1

export function scrollCue(box: {
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}): ScrollCue {
  const hidden = box.scrollWidth - box.clientWidth
  if (hidden <= SLACK_PX) return 'none'
  const left = box.scrollLeft > SLACK_PX
  const right = box.scrollLeft < hidden - SLACK_PX
  return left && right ? 'both' : left ? 'left' : 'right'
}

export function cueText(cue: Exclude<ScrollCue, 'none'>, many: string): string {
  return `More ${many.toLowerCase()} to the ${cue === 'both' ? 'left and right' : cue}`
}

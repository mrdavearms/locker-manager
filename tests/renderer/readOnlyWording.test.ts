import { describe, expect, it } from 'vitest'
import type { ReadOnlyView } from '../../src/shared/fileState'
import { readOnlyDetail } from '../../src/renderer/src/lib/readOnlyWording'

const view = (over: Partial<ReadOnlyView> = {}): ReadOnlyView => ({
  reason: 'lost_lock',
  holder: null,
  canTakeOver: false,
  canStartEditing: false,
  ...over
})

describe('the read-only banner after editing was taken over', () => {
  it('says a backup was kept only when one was', () => {
    expect(readOnlyDetail(view(), false)).toMatch(/was kept as a backup/)
    expect(readOnlyDetail(view(), true)).not.toMatch(/was kept as a backup/)
  })

  // What to do next is the button on show, or closing the file when there is none.
  for (const [name, over, next] of [
    ['while they are editing', {}, /then close the file/],
    ['when they have finished', { canStartEditing: true }, /then choose Start editing/],
    [
      'when their computer has gone quiet',
      { reason: 'stale_lock', canTakeOver: true },
      /then choose Take over editing/
    ],
    ['when their lock is seen again', { reason: 'locked' }, /then close the file/]
  ] as const)
    it(`says the changes are not saved anywhere ${name}`, () => {
      const text = readOnlyDetail(view(over), true)
      expect(text).toMatch(/still open on this computer/)
      expect(text).toMatch(/not been saved anywhere/)
      expect(text).toMatch(next)
      expect(text).not.toMatch(/updates by itself/)
    })

  it('still warns that the other person may be working before taking over', () => {
    expect(readOnlyDetail(view({ reason: 'stale_lock', canTakeOver: true }), true)).toMatch(
      /sure they are not working on it/
    )
  })
})

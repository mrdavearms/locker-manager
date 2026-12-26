import { describe, expect, it } from 'vitest'
import { changesLockedReason } from '../../src/renderer/src/lib/whyNot'

const free = { editingBy: null, needsNewerApp: false, inConflict: false }

describe('why changes are greyed', () => {
  it('names who is editing', () => {
    expect(changesLockedReason({ ...free, editingBy: 'Hannah on OFFICE-PC' })).toBe(
      'You cannot make changes while Hannah on OFFICE-PC is editing this file.'
    )
  })
  it('puts a newer file or a conflict first', () => {
    expect(changesLockedReason({ ...free, editingBy: 'x', needsNewerApp: true })).toMatch(/newer/)
    expect(changesLockedReason({ ...free, inConflict: true })).toMatch(/two versions/)
  })
  it('falls back to read-only', () => {
    expect(changesLockedReason(free)).toBe('You cannot make changes while this file is read-only.')
  })
})

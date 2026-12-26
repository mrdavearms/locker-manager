import { describe, expect, it } from 'vitest'
import { escapeClosesPanel } from '../../src/renderer/src/lib/detailPanel'

// Escape closes the panel beside a list. Pressed while typing, it must not: the panel
// would go, and with it whatever had been typed and not saved.

const at = (tagName: string, type?: string, isContentEditable = false) => ({
  tagName,
  isContentEditable,
  ...(type === undefined ? {} : { type })
})

describe('escapeClosesPanel', () => {
  it.each([
    ['a text box', at('INPUT', 'text')],
    ['an email box', at('INPUT', 'email')],
    ['a date box', at('INPUT', 'date')],
    ['a search box', at('INPUT', 'search')],
    ['a number box', at('INPUT', 'number')],
    ['a notes box', at('TEXTAREA', 'textarea')],
    ['a drop-down', at('SELECT', 'select-one')],
    ['editable text', at('DIV', undefined, true)]
  ])('leaves the panel open from %s', (_name, target) => {
    expect(escapeClosesPanel(target)).toBe(false)
  })

  it.each([
    ['the panel heading', at('H2')],
    ['a button', at('BUTTON', 'submit')],
    ['a tick box', at('INPUT', 'checkbox')],
    ['a radio button', at('INPUT', 'radio')],
    ['the page itself', at('BODY')],
    ['nothing at all', null]
  ])('closes the panel from %s', (_name, target) => {
    expect(escapeClosesPanel(target)).toBe(true)
  })
})

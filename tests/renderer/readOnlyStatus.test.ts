import { expect, it } from 'vitest'
import { readOnlyStatus } from '../../src/renderer/src/lib/readOnlyWording'

const OPENED = '2026-10-06T09:12:00Z'

it('the bottom line says the file is up to date only when nothing here is unsaved', () => {
  expect(readOnlyStatus(OPENED, false)).toMatch(/^Up to date as of .*6 Oct 2026/)
  expect(readOnlyStatus(OPENED, true)).toBe('Your last changes are not saved anywhere')
})

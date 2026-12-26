import { readFileSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import initSqlJs from 'sql.js'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// Leavers at the start of the year: possible leavers are left out of allocation unless
// included, can be marked as left together after a question with the counts, and Undo
// puts them back. SYNTHETIC demo school.

/** The fixture with three Year 7 students missing from the "latest import". */
async function withPossibleLeavers(): Promise<string> {
  const path = placeFixture(sharedFolder())
  const SQL = await initSqlJs()
  const db = new SQL.Database(readFileSync(path))
  db.run(`UPDATE student SET not_in_import_since = '2026-10-05' WHERE id IN
    (SELECT id FROM student WHERE active = 1 AND group_code = '07A' ORDER BY external_id LIMIT 3)`)
  writeFileSync(path, db.export())
  db.close()
  return path
}

async function open(path: string): ReturnType<typeof launchApp> {
  const l = await launchApp()
  await l.page.setViewportSize({ width: 1400, height: 1000 })
  await answerNextDialog(l.app, 'open', path)
  await l.page.getByTestId('open-file').click()
  await expect(l.page.getByTestId('school-name')).toBeVisible()
  return l
}

const placed = async (p: Page): Promise<number> => {
  await p.getByTestId('make-draft').click()
  return Number(/(\d+) students placed/.exec(await p.getByText(/students placed/).innerText())![1])
}

test('possible leavers are left out of the draft, with a switch to include them', async () => {
  const l = await open(await withPossibleLeavers())
  const p = l.page
  await p.getByTestId('nav-lockers').click()
  await p.getByTestId('open-allocate').click()
  await expect(p.getByTestId('leavers-choice')).toContainText('3 possible leavers left out')
  const without = await placed(p)
  await expect(p.getByText(/students placed\./)).toContainText('3 possible leavers left out.')

  await p.getByRole('checkbox', { name: 'Include possible leavers' }).check()
  await expect(p.getByTestId('commit-allocation')).toHaveCount(0)
  await expect(p.getByTestId('leavers-choice')).toContainText('3 possible leavers included')
  expect(await placed(p)).toBe(without + 3)
  await l.close()
})

test('Mark all as left asks first with the counts, and Undo puts everyone back', async () => {
  const l = await open(await withPossibleLeavers())
  const p = l.page
  await p.getByTestId('nav-lockers').click()
  await p.getByTestId('open-allocate').click()
  await p.getByRole('checkbox', { name: 'Include possible leavers' }).check()
  await p.getByTestId('make-draft').click()
  await p.getByTestId('commit-allocation').click()
  await expect(p.getByTestId('allocation-done')).toContainText('given out')

  await p.getByTestId('nav-students').click()
  const tab = p.getByRole('tab', { name: /Possible leavers/ })
  await tab.click()
  await expect(p.locator('tbody tr')).toHaveCount(3)
  await p.getByTestId('mark-all-left').click()
  const dialog = p.getByTestId('mark-all-left-confirm')
  await expect(dialog).toContainText('Mark 3 students as left?')
  await expect(dialog).toContainText('They hold 3 lockers.')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(p.locator('tbody tr')).toHaveCount(3)

  await p.getByTestId('mark-all-left').focus()
  await p.keyboard.press('Enter')
  await p.getByTestId('mark-all-left-accept').focus()
  await p.keyboard.press('Enter')
  await expect(p.getByTestId('message-strip')).toContainText(
    '3 students marked as left. 3 lockers freed.'
  )
  await expect(p.getByTestId('mark-all-left')).toHaveCount(0)
  await expect(tab).toBeFocused()

  await p.getByTestId('message-undo').click()
  await expect(p.locator('tbody tr')).toHaveCount(3)
  await p.getByTestId('nav-history').click()
  await expect(p.getByTestId('history-rows')).toContainText('Marked possible leavers as left')
  await l.close()
})

test('a student with no locker can be marked as left from their panel', async () => {
  const l = await open(placeFixture(sharedFolder()))
  const p = l.page
  await p.getByTestId('nav-students').click()
  await p.locator('tbody tr').first().click()
  await p.getByTestId('left-no-locker').click()
  await expect(p.getByRole('dialog')).toContainText('They hold no locker')
  await p.getByTestId('confirm-left').click()
  await expect(p.getByTestId('message-strip')).toContainText('has left.')
  await expect(p.getByText(/^Left on /)).toBeVisible()
  await l.close()
})

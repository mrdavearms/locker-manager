import { expect, test } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// Replace this lock: a lost, cut or swapped lock on one locker, from the Lockers screen
// and the student's panel. SYNTHETIC demo school.

test('replace a held lock, then swap it for a fixed-code padlock', async () => {
  const share = sharedFolder()
  const l = await launchApp()
  const p = l.page
  await answerNextDialog(l.app, 'open', placeFixture(share))
  await p.getByTestId('open-file').click()

  await p.getByTestId('nav-lockers').click()
  await p.getByTestId('open-allocate').click()
  await p.getByTestId('make-draft').click()
  await expect(p.getByText(/students placed/)).toBeVisible()
  await p.getByTestId('commit-allocation').click()
  await expect(p.getByTestId('allocation-done')).toContainText('given out')

  // The Lockers screen: a held locker gets a new lock and a new code.
  await p.getByTestId('nav-lockers').click()
  await p.locator('button[data-locker-id]:not([aria-label*=", spare"])').first().click()
  await p.getByTestId('replace-lock-open').click()
  const dialog = p.getByTestId('replace-lock')
  const confirm = p.getByTestId('confirm-replace-lock')
  await expect(confirm).toBeDisabled()
  await expect(dialog).toContainText('Choose what happened to the old lock first.')
  await dialog.getByLabel('What happened to the old lock?').selectOption('lost')
  await dialog
    .getByLabel('Kind of new lock')
    .selectOption({ label: 'Combination padlock (settable)' })
  await confirm.click()
  await expect(p.getByTestId('issued-dialog')).toContainText('The code for the student to set')
  await p.getByRole('button', { name: 'Done' }).click()
  await expect(p.locator('[data-detail-panel]')).toContainText('Combination padlock (settable)')

  // The student's panel: swapped for a fixed-code padlock, whose code is typed in.
  await p.locator('[data-detail-panel]').getByTitle('Open this student to move them').click()
  await p.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await p.getByTestId('replace-lock-open').click()
  await dialog.getByLabel('What happened to the old lock?').selectOption('retired')
  await dialog
    .getByLabel('Kind of new lock')
    .selectOption({ label: 'Combination padlock (fixed code)' })
  await dialog.getByLabel('Code (optional)').fill('1234')
  await confirm.click()
  await expect(p.getByTestId('message-strip')).toContainText('Lock replaced')
  await expect(dialog).toHaveCount(0)
  await p.getByTestId('show-code').click()
  await expect(p.getByLabel('Code 1 2 3 4')).toBeVisible()
  await l.close()
})

test('recording a new padlock shows the serial on record and says blank removes it', async () => {
  const share = sharedFolder()
  const l = await launchApp()
  const p = l.page
  await answerNextDialog(l.app, 'open', placeFixture(share))
  await p.getByTestId('open-file').click()

  await p.getByTestId('nav-lockers').click()
  await p.locator('button[data-locker-id]').first().click()
  await p.getByTestId('replace-lock-open').click()
  const replace = p.getByTestId('replace-lock')
  await replace.getByLabel('What happened to the old lock?').selectOption('lost')
  await replace
    .getByLabel('Kind of new lock')
    .selectOption({ label: 'Combination padlock (fixed code)' })
  await replace.getByLabel('Code (optional)').fill('1234')
  await replace.getByLabel('Serial (optional)').fill('SN-0001')
  await p.getByTestId('confirm-replace-lock').click()
  await expect(replace).toHaveCount(0)

  await p.getByTestId('record-padlock-open').click()
  await expect(p.getByTestId('record-padlock')).toContainText(
    'On record now: SN-0001. Leaving this blank removes it.'
  )
  await l.close()
})

test('replacing a lock starts with the dials of the lock there now', async () => {
  const l = await launchApp()
  const p = l.page
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await p.getByTestId('open-file').click()
  await p.getByTestId('nav-lockers').click()
  await p.locator('button[data-locker-id]').first().click()
  const dialog = p.getByTestId('replace-lock')
  const dials = dialog.getByLabel('Numbers in the code')

  // The school's usual lock has 4 dials; this locker gets one with 3.
  await p.getByTestId('replace-lock-open').click()
  await expect(dials).toHaveValue('4')
  await dialog.getByLabel('What happened to the old lock?').selectOption('lost')
  await dials.selectOption('3')
  await p.getByTestId('confirm-replace-lock').click()
  await expect(dialog).toHaveCount(0)

  await p.getByTestId('replace-lock-open').click()
  await expect(dials).toHaveValue('3')
  await l.close()
})

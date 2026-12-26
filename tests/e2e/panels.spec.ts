import { expect, test } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// The locker and student panels open where the person is, take the focus, and
// give it back. SYNTHETIC demo school, at a small window and a large one.

for (const size of [
  { width: 900, height: 640 },
  { width: 1440, height: 900 }
]) {
  test(`panels open in view and return the focus at ${size.width} by ${size.height}`, async () => {
    const l = await launchApp()
    const p = l.page
    await p.setViewportSize(size)
    await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
    await p.getByTestId('open-file').click()

    await p.getByTestId('nav-lockers').click()
    const tile = p.getByRole('button', { name: /^Locker 3,/ })
    const panel = p.getByLabel('Locker 3', { exact: true })
    const heading = panel.getByRole('heading', { level: 2 })
    await tile.click()
    await expect(heading).toBeFocused()
    await expect(heading).toBeInViewport({ ratio: 1 })

    // Escape in a dialog opened from the panel closes the dialog only.
    await panel.getByRole('button', { name: 'Renumber…' }).click()
    await expect(p.getByRole('dialog')).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await expect(panel).toBeVisible()

    await heading.focus()
    await p.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(tile).toBeFocused()
    await expect(tile).toBeInViewport()

    // Choosing the same locker again brings the panel back into view; Close returns too.
    await tile.click()
    await expect(heading).toBeFocused()
    await p.evaluate('window.scrollTo(0, 0)')
    await tile.click()
    await expect(heading).toBeFocused()
    await expect(heading).toBeInViewport({ ratio: 1 })
    await panel.getByRole('button', { name: 'Close' }).click()
    await expect(tile).toBeFocused()

    await p.getByTestId('nav-students').click()
    const row = p.getByRole('row').nth(3)
    const name = row.getByRole('button')
    const who = (await name.textContent())!.split(',')[0]!
    await name.click()
    const student = p.getByRole('complementary', { name: new RegExp(who) })
    const title = student.getByRole('heading', { level: 2 })
    await expect(title).toBeFocused()
    await expect(title).toBeInViewport({ ratio: 1 })
    await p.keyboard.press('Escape')
    await expect(student).toHaveCount(0)
    await expect(name).toBeFocused()
    await expect(name).toBeInViewport()

    // A click elsewhere in the row works the same way.
    await row.getByRole('cell').nth(1).click()
    await expect(title).toBeFocused()
    await student.getByRole('button', { name: 'Close' }).click()
    await expect(name).toBeFocused()
    await l.close()
  })
}

test('Escape while typing keeps the student panel open, with what was typed', async () => {
  const l = await launchApp()
  const p = l.page
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await p.getByTestId('open-file').click()
  await p.getByTestId('nav-students').click()
  await p.locator('[data-student-id]').first().click()
  const panel = p.locator('[data-detail-panel]')
  const surname = panel.getByLabel('Last name')
  await surname.fill('SYNTHETIC-Corrected')
  await p.keyboard.press('Escape')
  await expect(surname).toHaveValue('SYNTHETIC-Corrected')

  await panel.getByRole('heading', { level: 2 }).focus()
  await p.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await l.close()
})

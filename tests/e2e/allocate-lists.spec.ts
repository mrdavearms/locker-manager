import { expect, test } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// Typing a list of year levels or groups in an allocation line, one key at a time,
// as a person does. SYNTHETIC demo school.

test('commas can be typed in Year levels and Groups, and both year levels are allocated', async () => {
  const l = await launchApp()
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await l.page.getByTestId('open-file').click()
  await l.page.getByTestId('nav-lockers').click()
  await l.page.getByTestId('open-allocate').click()
  await expect(l.page.getByLabel('Name').first()).toHaveValue('Year 7 side')

  // How many the two usual lines place, to compare with one line for both years.
  await l.page.getByTestId('make-draft').click()
  const placed = l.page.getByText(/students placed/)
  await expect(placed).toBeVisible()
  const usual = /(\d+) students placed/.exec((await placed.textContent())!)![1]!

  await l.page.getByRole('button', { name: 'Remove Year 8 side' }).click()
  const years = l.page.locator('#rule-years-0')
  await years.fill('')
  await years.pressSequentially('7, 8')
  await expect(years).toHaveValue('7, 8')
  const groups = l.page.locator('#rule-groups-0')
  await groups.pressSequentially('07A, 07B')
  await expect(groups).toHaveValue('07A, 07B')
  await groups.fill('')
  const last = l.page.locator('#plan-last')
  await last.fill('')
  await last.pressSequentially('HUB, ZZZ')
  await expect(last).toHaveValue('HUB, ZZZ')
  await l.page.locator('#rule-area-0').selectOption('')

  await l.page.getByTestId('make-draft').click()
  await expect(l.page.getByText(`${usual} students placed`)).toBeVisible()
  await expect(l.page.getByText(/match no line above/)).toHaveCount(0)
  await l.close()
})

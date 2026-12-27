import { expect, test, type Page } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// What a keyboard or screen reader user needs when the screen changes: a skip
// link, the focus on the new heading, announcements, and arrow keys on tabs.
// SYNTHETIC demo school.

async function open(): ReturnType<typeof launchApp> {
  const l = await launchApp()
  await l.page.setViewportSize({ width: 1300, height: 900 })
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await l.page.getByTestId('open-file').click()
  await expect(l.page.getByTestId('school-name')).toBeVisible()
  return l
}

const activeInMain = (page: Page): Promise<boolean> =>
  page.evaluate<boolean>(`!!document.activeElement.closest('main')`)

test('a skip link reaches the main content', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('open-find').focus()
  await p.keyboard.press('Shift+Tab')
  const skip = p.getByRole('link', { name: 'Skip to main content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await p.keyboard.press('Enter')
  await expect(p.locator('main')).toBeFocused()
  await p.keyboard.press('Tab')
  expect(await activeInMain(p)).toBe(true)
  await l.close()
})

test('changing screen moves the focus to the new heading', async () => {
  const l = await open()
  const p = l.page
  for (const nav of ['students', 'lockers', 'letters', 'reports', 'history', 'settings', 'home']) {
    await p.getByTestId(`nav-${nav}`).click()
    await expect(p.getByRole('heading', { level: 1 }), nav).toBeFocused()
  }
  await p.getByTestId('task-start-next-year').click()
  await expect(p.getByRole('heading', { level: 1, name: 'Start next year' })).toBeFocused()
  await p.getByTestId('open-help').click()
  await expect(p.getByRole('heading', { level: 1, name: 'Guide' })).toBeFocused()
  await l.close()
})

test('the save status is announced politely', async () => {
  const l = await open()
  await expect(l.page.getByRole('status').filter({ hasText: /saved/i })).toHaveAttribute(
    'data-testid',
    'save-status'
  )
  await l.close()
})

test('Find points at the chosen result while the arrow keys move', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('open-find').click()
  const input = p.getByRole('combobox')
  await input.fill('an')
  const options = p.getByRole('option')
  await expect(options.nth(1)).toBeVisible()
  for (const i of [0, 1]) {
    await expect(options.nth(i)).toHaveAttribute('aria-selected', 'true')
    const id = await options.nth(i).getAttribute('id')
    expect(id).toBeTruthy()
    await expect(input).toHaveAttribute('aria-activedescendant', id!)
    await p.keyboard.press('ArrowDown')
  }
  await input.fill('zzzzzz')
  await expect(p.getByText('Nothing found.')).toBeVisible()
  await expect(input).not.toHaveAttribute('aria-activedescendant')
  await l.close()
})

test('a field’s hint is read with the field', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('nav-letters').click()
  await p.getByTestId('letters-mode-lockers').check()
  await expect(p.getByLabel('Locker numbers')).toHaveAccessibleDescription(
    'For example 1-10, 15, 102'
  )
  await l.close()
})

test('arrow keys move along the tabs on Students and Settings', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('nav-students').click()
  const show = p.getByRole('tablist', { name: 'Show' })
  await show.getByRole('tab', { name: /^Enrolled/ }).focus()
  await p.keyboard.press('ArrowRight')
  await expect(show.getByRole('tab', { name: /^No locker/ })).toBeFocused()
  await expect(show.getByRole('tab', { name: /^No locker/ })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('ArrowLeft')
  await expect(show.getByRole('tab', { name: /^Left/ })).toBeFocused()
  // One Tab stop: the next Tab leaves the list.
  await p.keyboard.press('Tab')
  await expect(p.getByTestId('student-search')).toBeFocused()

  await p.getByTestId('nav-settings').click()
  const tabs = p.getByRole('tablist', { name: 'Settings' })
  await tabs.getByRole('tab', { name: 'School' }).focus()
  await p.keyboard.press('ArrowDown')
  await expect(tabs.getByRole('tab', { name: 'Words we use' })).toBeFocused()
  await expect(tabs.getByRole('tab', { name: 'Words we use' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await p.keyboard.press('End')
  await expect(tabs.getByRole('tab', { name: 'This computer' })).toBeFocused()
  await p.keyboard.press('Tab')
  await expect(tabs.locator(':focus')).toHaveCount(0)
  await expect(p.getByRole('tabpanel', { name: 'This computer' })).toBeVisible()
  await l.close()
})

test('a new screen opens at the top, not as far down as the last one', async () => {
  const l = await launchApp()
  const p = l.page
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await p.getByTestId('open-file').click()
  await p.getByTestId('nav-students').click()
  await expect(p.getByRole('heading', { level: 1, name: 'Students' })).toBeFocused()
  await p.evaluate('window.scrollTo(0, 400)')
  await expect.poll(() => p.evaluate('window.scrollY')).toBeGreaterThan(300)
  // Clicked in the page, so that the test does not scroll the menu into view first.
  await p
    .getByTestId('nav-lockers')
    .evaluate((b) => (b as unknown as { click: () => void }).click())
  await expect(p.getByRole('heading', { level: 1, name: 'Lockers' })).toBeFocused()
  await expect.poll(() => p.evaluate('window.scrollY')).toBe(0)
  await l.close()
})

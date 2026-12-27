import { expect, test, type Page } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// The locker grid by keyboard and screen reader. SYNTHETIC demo school.

interface Focused {
  name: string
  x: number
  y: number
}

const focused = (page: Page): Promise<Focused> =>
  page.evaluate<Focused>(`(() => {
    const el = document.activeElement
    const r = el.getBoundingClientRect()
    return {
      name: el.getAttribute('aria-label') ?? '',
      x: Math.round(r.left + window.scrollX),
      y: Math.round(r.top + window.scrollY)
    }
  })()`)

async function openLockers(): ReturnType<typeof launchApp> {
  const l = await launchApp()
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await l.page.getByTestId('open-file').click()
  await l.page.getByTestId('nav-lockers').click()
  await expect(l.page.getByRole('button', { name: /^Locker 1,/ })).toBeVisible()
  return l
}

test('each bank is one Tab stop and the arrow keys move between lockers', async () => {
  const l = await openLockers()
  const p = l.page
  const stops = p.locator('button[data-locker-id][tabindex="0"]')
  const banks = await p.locator('[data-bank]').count()
  expect(banks).toBeGreaterThan(1)
  await expect(stops).toHaveCount(banks)

  for (let i = 0; i < 60 && !(await focused(p)).name.startsWith('Locker '); i++)
    await p.keyboard.press('Tab')
  const first = await focused(p)
  expect(first.name).toMatch(/^Locker 1,/)

  await p.keyboard.press('ArrowRight')
  const right = await focused(p)
  expect(right.y).toBe(first.y)
  expect(right.x).toBeGreaterThan(first.x)
  await p.keyboard.press('ArrowDown')
  const below = await focused(p)
  expect(below.x).toBe(right.x)
  expect(below.y).toBeGreaterThan(right.y)
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('ArrowUp')
  expect((await focused(p)).name).toBe(first.name)
  // The edges hold.
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('ArrowLeft')
  expect((await focused(p)).name).toBe(first.name)

  // Tab leaves the bank in one press; Shift+Tab comes back to the same locker.
  await p.keyboard.press('ArrowRight')
  const left = await focused(p)
  await p.keyboard.press('Tab')
  expect((await focused(p)).name).not.toBe(left.name)
  expect(
    await p.evaluate<boolean>(
      `document.activeElement.closest('[data-bank]') !== document.querySelector('[data-bank]')`
    )
  ).toBe(true)
  await p.keyboard.press('Shift+Tab')
  expect((await focused(p)).name).toBe(left.name)

  // Enter chooses, and the tile says so.
  const tile = p.getByRole('button', { name: left.name, exact: true })
  await expect(tile).toHaveAttribute('aria-pressed', 'false')
  await p.keyboard.press('Enter')
  await expect(tile).toHaveAttribute('aria-pressed', 'true')
  await l.close()
})

test('a tile’s name says accessible and out of service, shows a marker and never a code', async () => {
  const l = await openLockers()
  const p = l.page
  const tile = p.getByRole('button', { name: /^Locker 1,/ })
  await tile.click()
  const panel = p.getByLabel('Locker 1', { exact: true })
  const accessible = panel.getByRole('checkbox', { name: /Accessible/ })
  if (!(await accessible.isChecked())) await accessible.click()
  await expect(tile).toHaveAccessibleName(/, accessible$/)
  await expect(tile.getByTestId('out-marker')).toHaveCount(0)

  await panel.getByRole('button', { name: 'Out of service…' }).click()
  await p.getByLabel('Why?').fill('SYNTHETIC broken hinge')
  await p.getByRole('button', { name: /^Mark out of service/ }).click()
  // A held locker goes on to the student to move them; come back.
  await p.getByTestId('nav-lockers').click()
  await expect(tile).toHaveAccessibleName(/, out of service, accessible$/)
  await expect(tile.getByTestId('out-marker')).toBeVisible()

  const names = await p
    .locator('button[data-locker-id]')
    .evaluateAll((els) =>
      els.map((e) => `${e.getAttribute('aria-label')}|${e.getAttribute('title') ?? ''}`)
    )
  const plain = /^Locker \d+, [^,|\d]+(, (out of service|reserved))?(, accessible)?\|$/
  expect(names.filter((n) => !plain.test(n))).toEqual([])
  await l.close()
})

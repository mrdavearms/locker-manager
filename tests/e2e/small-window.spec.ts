import { expect, test, type Page } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// Small windows, small targets and dark mode. SYNTHETIC demo school.

async function open(width = 900, height = 640): ReturnType<typeof launchApp> {
  const l = await launchApp()
  await l.page.setViewportSize({ width, height })
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await l.page.getByTestId('open-file').click()
  await expect(l.page.getByTestId('school-name')).toBeVisible()
  return l
}

/** The focused control, when the bottom bar covers any of it. */
const covered = (page: Page): Promise<string | null> =>
  page.evaluate<string | null>(`(() => {
    const el = document.activeElement
    const bar = document.querySelector('[data-testid="status-bar"]')
    if (!el || bar.contains(el) || el === document.body) return null
    const r = el.getBoundingClientRect()
    return r.bottom > bar.getBoundingClientRect().top + 1
      ? (el.textContent || el.tagName).trim().slice(0, 40)
      : null
  })()`)

test('the bottom bar never covers the control that has the focus', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('nav-students').click()
  await expect(p.getByRole('row').nth(20)).toBeAttached()
  const hidden: string[] = []
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press('Tab')
    const c = await covered(p)
    if (c) hidden.push(c)
  }
  expect(hidden).toEqual([])
  await l.close()
})

test('Students shows 12 or more whole rows at 1200 by 768, and its headings stay put', async () => {
  const l = await open(1200, 768)
  const p = l.page
  await p.getByTestId('nav-students').click()
  await expect(p.getByRole('row').nth(60)).toBeAttached()
  const whole = await p.evaluate<number>(`(() => {
    const bar = document.querySelector('[data-testid="status-bar"]').getBoundingClientRect().top
    return [...document.querySelectorAll('tbody tr')]
      .filter((r) => r.getBoundingClientRect().bottom <= bar).length
  })()`)
  expect(whole).toBeGreaterThanOrEqual(12)
  await p.evaluate('window.scrollTo(0, 1200)')
  await expect
    .poll(() => p.evaluate(`document.querySelector('th').getBoundingClientRect().top`))
    .toBe(0)
  await l.close()
})

test('the tour’s step dots are at least 24 by 24 pixels', async () => {
  const l = await open(1300, 900)
  const p = l.page
  // No scale-in, so the dialog is measured at its real size.
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.getByTestId('open-help').click()
  await p.getByTestId('help-tour').click()
  const dots = p.getByRole('list', { name: 'Tour steps' }).getByRole('button')
  await expect(dots.first()).toBeVisible()
  for (const dot of await dots.all()) {
    const box = (await dot.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24)
  }
  await l.close()
})

test('the allocation draft is readable in dark mode', async () => {
  const l = await open(1300, 900)
  const p = l.page
  await p.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await p.getByTestId('nav-lockers').click()
  await p.getByRole('button', { name: /^Locker 1,/ }).click()
  await p.getByRole('button', { name: 'Out of service…' }).click()
  await p.getByLabel('Why?').fill('SYNTHETIC broken hinge')
  await p.getByRole('button', { name: 'Mark out of service' }).click()
  await p.getByTestId('open-allocate').click()
  await p.getByTestId('make-draft').click()
  await expect(p.getByTestId('commit-allocation')).toBeVisible()
  await p.waitForTimeout(600)
  // In dark mode every tile is dark with light words, the greyed ones too (axe
  // does not look at greyed buttons).
  const light = await p.evaluate<string[]>(`[...document.querySelectorAll('button.h-16')]
    .filter((b) => {
      const sum = (c) => c.match(/\\d+/g).slice(0, 3).reduce((t, n) => t + Number(n), 0)
      const s = getComputedStyle(b)
      return sum(s.backgroundColor) > 360 || sum(s.color) < 360
    })
    .map((b) => b.getAttribute('aria-label'))`)
  expect(light.slice(0, 5)).toEqual([])
  await l.close()
})

test('an open dialog covers the bottom bar', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('operator-chip').click()
  await expect(p.getByRole('dialog')).toBeVisible()
  // Clicks are switched off behind a dialog, which would hide the bar from the check.
  const onTop = await p.evaluate<boolean>(`(() => {
    const bar = document.querySelector('[data-testid="status-bar"]')
    bar.style.pointerEvents = 'auto'
    const r = bar.getBoundingClientRect()
    return !bar.contains(document.elementFromPoint(r.left + 40, r.top + r.height / 2))
  })()`)
  expect(onTop).toBe(true)
  await l.close()
})

test('the Locker column stays in view beside an open student', async () => {
  const l = await open(1024, 768)
  const p = l.page
  await p.getByTestId('nav-students').click()
  await p.locator('[data-student-id]').first().click()
  await expect(p.locator('[data-detail-panel]')).toBeVisible()
  const table = p.getByRole('table', { name: 'Students' })
  const past: number = await table.evaluate(`(t) => {
    const heads = [...t.querySelectorAll('th')].filter((h) => h.offsetWidth > 0)
    const box = t.parentElement.getBoundingClientRect()
    return heads.at(-1).getBoundingClientRect().right - box.right
  }`)
  expect(past).toBeLessThanOrEqual(1)
  await l.close()
})

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import initSqlJs from 'sql.js'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from '../e2e/launch'

// Not a test of anything: saves pictures of the main screens so a visual change
// can be compared before and after. The school is the SYNTHETIC fixture.

const out = resolve('screens-out', process.env['SCREENS_LABEL'] || 'current')

const SCREENS = [
  ['home', 'nav-home'],
  ['students', 'nav-students'],
  ['lockers', 'nav-lockers'],
  ['labels', 'nav-print'],
  ['letters', 'nav-letters'],
  ['reports', 'nav-reports'],
  ['history', 'nav-history'],
  ['settings', 'nav-settings']
] as const

/** Saves the screen as <name>-light.png and <name>-dark.png, or light only. */
async function shoot(
  page: Page,
  name: string,
  schemes: readonly ('light' | 'dark')[] = ['light', 'dark']
): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect(page.getByText('Loading…')).toHaveCount(0)
  // Previews drawn after the heading (letters, labels) get a moment to arrive.
  await page.waitForTimeout(1000)
  await capture(page, name, schemes)
}

/** The pictures alone: an open dialog hides the screen's heading from shoot's check. */
async function capture(
  page: Page,
  name: string,
  schemes: readonly ('light' | 'dark')[] = ['light', 'dark']
): Promise<void> {
  for (const colorScheme of schemes) {
    await page.emulateMedia({ colorScheme })
    await page.screenshot({ path: join(out, `${name}-${colorScheme}.png`), animations: 'disabled' })
  }
}

test('screenshots of every main screen', async () => {
  mkdirSync(out, { recursive: true })
  const l = await launchApp()
  try {
    await shoot(l.page, 'welcome')
    await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
    await l.page.getByTestId('open-file').click()
    for (const [name, nav] of SCREENS) {
      await l.page.getByTestId(nav).click()
      await shoot(l.page, name)
    }
    await l.page.getByTestId('nav-students').click()
    await l.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(900, 640))
    await expect.poll(() => l.page.evaluate('window.innerWidth')).toBeLessThanOrEqual(900)
    await shoot(l.page, 'students-900x640', ['light'])
  } finally {
    await l.close()
  }
})

const IMPORT_FILES = ['7', '8'].map((y) =>
  resolve(`tests/fixtures/import/Student Year Level Year ${y} Export - SYNTHETIC.csv`)
)

const rpc = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate<T>(
    `window.api.rpc(${JSON.stringify(method)}, ${JSON.stringify(params)}).then((r) => {
      if (!r.ok) throw new Error(r.message)
      return r.value
    })`
  )

/** The SYNTHETIC school with three Year 7 students missing from the "latest import". */
async function schoolWithLeavers(): Promise<string> {
  const path = placeFixture(sharedFolder())
  const SQL = await initSqlJs()
  const db = new SQL.Database(readFileSync(path))
  db.run(`UPDATE student SET not_in_import_since = '2026-10-05' WHERE id IN
    (SELECT id FROM student WHERE active = 1 AND group_code = '07A' ORDER BY external_id LIMIT 3)`)
  writeFileSync(path, db.export())
  db.close()
  return path
}

test('screenshots of a school with lockers given out', async () => {
  mkdirSync(out, { recursive: true })
  const l = await launchApp()
  const p = l.page
  try {
    await answerNextDialog(l.app, 'open', await schoolWithLeavers())
    await p.getByTestId('open-file').click()
    await expect(p.getByTestId('school-name')).toBeVisible()

    // One locker in each state before the draft, so the draft shows them all.
    const lockers = await rpc<{ id: string; number: string }[]>(p, 'lockers.list', {})
    const locker = (n: string): string => lockers.find((x) => x.number === n)!.id
    const [student] = await rpc<{ id: string }[]>(p, 'students.list', { filter: 'no_locker' })
    await rpc(p, 'student.assign', { studentId: student!.id, lockerId: locker('2') })
    await rpc(p, 'locker.update', {
      id: locker('3'),
      status: 'out_of_service',
      outOfServiceReason: 'SYNTHETIC broken hinge'
    })
    await rpc(p, 'locker.update', { id: locker('5'), status: 'reserved' })

    await p.getByTestId('nav-lockers').click()
    await p.getByTestId('open-allocate').click()
    await p.getByTestId('make-draft').click()
    const draft = p.getByRole('heading', { name: 'The draft' })
    await expect(draft).toBeVisible()
    // The plan above the draft changes height while it saves, so scroll once it has settled.
    await p.waitForTimeout(1000)
    // A real function: Playwright does not call one given as text.
    await draft.evaluate((h) => (h as unknown as { scrollIntoView: () => void }).scrollIntoView())
    await expect(draft).toBeInViewport({ ratio: 0.9 })
    await capture(p, 'allocate-draft')
    await p.getByTestId('commit-allocation').click()
    await expect(p.getByTestId('allocation-done')).toBeVisible()

    // Reserved while a student still holds it.
    await rpc(p, 'locker.update', { id: locker('4'), status: 'reserved' })
    await p.getByTestId('nav-lockers').click()
    await expect(p.locator(`[data-locker-id="${locker('4')}"]`)).toContainText('Reserved')
    await shoot(p, 'lockers-assigned')
    await p.locator(`[data-locker-id="${locker('1')}"]`).click()
    await expect(p.locator('[data-detail-panel]')).toBeVisible()
    await shoot(p, 'locker-panel')
    await p.getByTestId('replace-lock-open').click()
    await expect(p.getByTestId('replace-lock')).toBeVisible()
    await capture(p, 'replace-lock')
    await p.keyboard.press('Escape')
    await expect(p.getByTestId('replace-lock')).toHaveCount(0)

    await p.getByTestId('nav-students').click()
    await p.locator('[data-student-id]').first().click()
    await expect(p.locator('[data-detail-panel]')).toBeVisible()
    await shoot(p, 'student-panel')
    await p.getByRole('tab', { name: /Possible leavers/ }).click()
    await expect(p.getByTestId('mark-all-left')).toBeVisible()
    await shoot(p, 'possible-leavers')

    await p.getByTestId('start-import').click()
    await p.getByTestId('import-file-input').setInputFiles(IMPORT_FILES)
    await p.getByTestId('import-read').click()
    await p.getByTestId('import-next').click()
    await expect(p.getByTestId('import-problems')).toBeVisible()
    await shoot(p, 'import-check')
  } finally {
    await l.close()
  }
})

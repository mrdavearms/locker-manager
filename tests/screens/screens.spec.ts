import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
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

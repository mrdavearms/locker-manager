import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { answerNextDialog, launchApp, sharedFolder } from './launch'

// The import wizard by keyboard only (from the table of rows onwards): choosing
// the header row, and telling a skipped row from one to check. All SYNTHETIC.

const TABLE = [
  ['SYNTHETIC student export', '', '', '', ''],
  ['Student ID', 'First Name', 'Last Name', 'Year Level', 'Form Group'],
  ['SYN9001', 'Ava', 'Example', '7', '07A'],
  ['SYN9002', 'Ben', 'Sample', '7', '08A'],
  ['', 'Cal', 'Nobody', '7', '07A']
]
  .map((r) => r.join('\t'))
  .join('\n')

const focused = (page: Page): Promise<string> =>
  page.evaluate<string>("document.activeElement?.getAttribute('aria-label') ?? ''")

test('the header row is chosen with Tab, arrows and Enter; problems say Error or Warning', async () => {
  const l = await launchApp()
  const p = l.page
  await answerNextDialog(l.app, 'save', join(sharedFolder(), 'Locker data.lockers'))
  await p.getByTestId('new-file').click()
  await p.getByLabel('School name').fill('SYNTHETIC Import College')
  await p.getByRole('button', { name: 'Choose where to save…' }).click()
  await p.getByTestId('nav-home').click()
  await p.getByTestId('task-import-students').click()
  await p.getByLabel('Pasted table').fill(TABLE)
  await p.getByTestId('import-read').click()
  await expect(p.getByText('The highlighted row holds the column headings.')).toBeVisible()

  // Tab to the rows: one stop, on the row in use.
  for (let i = 0; i < 40 && !(await focused(p)).startsWith('Use row '); i++)
    await p.keyboard.press('Tab')
  expect(await focused(p)).toBe('Use row 2 as the column headings')
  const row = (n: number) => p.getByRole('button', { name: `Use row ${n} as the column headings` })
  await expect(row(2)).toHaveAttribute('aria-pressed', 'true')

  // Arrows move without choosing; Enter chooses.
  await p.keyboard.press('ArrowUp')
  expect(await focused(p)).toBe('Use row 1 as the column headings')
  await expect(row(2)).toHaveAttribute('aria-pressed', 'true')
  await p.keyboard.press('Enter')
  await expect(row(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByText(/^Choose a column for:/)).toBeVisible()

  // Back again, the same way.
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  await expect(row(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByText(/^Choose a column for:/)).toHaveCount(0)

  // One Tab leaves the rows.
  await p.keyboard.press('Tab')
  expect(await focused(p)).not.toMatch(/^Use row /)

  await p.getByTestId('import-next').click()
  const problems = p.getByTestId('import-problems')
  const error = problems.getByRole('listitem').filter({ hasText: 'No student ID' })
  const warning = problems.getByRole('listitem').filter({ hasText: 'looks like year 8' })
  await expect(error).toContainText('Error:')
  await expect(warning).toContainText('Warning:')
  const icon = async (row: typeof error): Promise<string | null> =>
    row.locator('svg').getAttribute('class')
  const names = (c: string | null): string => c?.match(/lucide-[a-z-]+/g)?.join(' ') ?? ''
  expect(names(await icon(error))).not.toBe(names(await icon(warning)))
  await l.close()
})

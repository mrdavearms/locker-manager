import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { answerNextDialog, launchApp, sharedFolder, type Launched } from './launch'

// A list with more rows than an import can read says so on every step. All SYNTHETIC.

const HEADER = 'Student ID,First name,Last name,Year level'
const list = (rows: number): string =>
  [HEADER, ...Array.from({ length: rows - 1 }, (_, i) => `SYN${i + 1},Alex,Lee,7`)].join('\r\n')

async function startImport(): Promise<Launched> {
  const l = await launchApp()
  await answerNextDialog(l.app, 'save', join(sharedFolder(), 'Locker data.lockers'))
  await l.page.getByTestId('new-file').click()
  await l.page.getByLabel('School name').fill('SYNTHETIC Long List College')
  await l.page.getByRole('button', { name: 'Choose where to save…' }).click()
  await l.page.getByTestId('nav-home').click()
  await l.page.getByTestId('task-import-students').click()
  return l
}

test('a file with 20,001 rows warns how many were read; 20,000 rows does not', async () => {
  test.setTimeout(120_000)
  const l = await startImport()
  const read = async (rows: number): Promise<void> => {
    await l.page.getByTestId('import-file-input').setInputFiles({
      name: 'SYNTHETIC long list.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(list(rows))
    })
    await l.page.getByTestId('import-read').click()
    await expect(l.page.getByTestId('import-next')).toBeVisible()
  }
  await read(20_001)
  const warning = l.page.getByTestId('import-cut-off')
  await expect(warning).toContainText('Only the first 20,000 rows of SYNTHETIC long list.csv')
  await expect(warning).toContainText('Possible leavers are not listed')
  await l.page.getByTestId('import-next').click()
  await expect(warning).toBeVisible()

  await l.page.getByRole('button', { name: 'Cancel import' }).click()
  await l.page.getByTestId('nav-home').click()
  await l.page.getByTestId('task-import-students').click()
  await read(20_000)
  await expect(warning).toHaveCount(0)
  await l.close()
})

test('a pasted table is read the same way as a file', async () => {
  const l = await startImport()
  await l.page.getByLabel('Pasted table').fill(list(3).replaceAll(',', '\t'))
  await l.page.getByTestId('import-read').click()
  await expect(l.page.getByRole('heading', { name: 'Pasted table' })).toBeVisible()
  await expect(l.page.getByTestId('import-cut-off')).toHaveCount(0)
  await l.page.getByTestId('import-next').click()
  await expect(l.page.getByText('2 students read')).toBeVisible()
  await l.close()
})

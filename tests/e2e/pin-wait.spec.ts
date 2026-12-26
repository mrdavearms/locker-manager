import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import initSqlJs from 'sql.js'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

/** The SYNTHETIC fixture is the demo school; make this copy an ordinary school file. */
async function schoolFile(): Promise<string> {
  const path = placeFixture(sharedFolder())
  const SQL = await initSqlJs()
  const db = new SQL.Database(readFileSync(path))
  db.run("UPDATE meta SET value = '0' WHERE key = 'demo'")
  writeFileSync(path, db.export())
  db.close()
  return path
}

test('after five wrong PINs, closing and starting the app again does not skip the wait', async () => {
  test.setTimeout(120_000)
  const path = await schoolFile()
  const userData = mkdtempSync(join(tmpdir(), 'lockers-e2e-pin-'))
  const first = await launchApp({ userData })
  await answerNextDialog(first.app, 'open', path)
  await first.page.getByTestId('open-file').click()
  await first.page.getByTestId('nav-settings').click()
  await first.page.getByRole('tab', { name: 'Privacy' }).click()
  await first.page.getByTestId('pin-new').fill('2580')
  await first.page.getByTestId('pin-again').fill('2580')
  await first.page.getByTestId('pin-save').click()
  await expect(first.page.getByTestId('pin-state')).toHaveText('A PIN is set.')
  const rpc = (page: typeof first.page, pin: string) =>
    page.evaluate((p) => {
      const w = globalThis as unknown as {
        api: { rpc: (method: string, params: unknown) => Promise<unknown> }
      }
      return w.api.rpc('privacy.unlock', { pin: p })
    }, pin)
  for (let i = 0; i < 5; i++)
    expect(await rpc(first.page, '1111')).toMatchObject({ message: 'That PIN is not right.' })
  await first.close()

  const again = await launchApp({ userData, keepPrefs: true })
  await answerNextDialog(again.app, 'open', path)
  await again.page.getByTestId('open-file').click()
  await expect(again.page.getByTestId('nav-settings')).toBeVisible()
  expect(await rpc(again.page, '2580')).toMatchObject({
    ok: false,
    message: expect.stringMatching(/^Too many wrong PINs\. Try again in \d+ seconds\.$/)
  })
  await again.close()
})

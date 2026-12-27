import { expect, test, type Page } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// What a locker tile says, and the cue on a bank wider than the window. SYNTHETIC school.

const rpc = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate<T>(
    `window.api.rpc(${JSON.stringify(method)}, ${JSON.stringify(params)}).then((r) => {
      if (!r.ok) throw new Error(r.message)
      return r.value
    })`
  )

test('tiles say their state in words, and a wide bank says there is more', async () => {
  const l = await launchApp()
  const p = l.page
  await p.setViewportSize({ width: 1200, height: 768 })
  await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
  await p.getByTestId('open-file').click()
  await expect(p.getByTestId('school-name')).toBeVisible()

  const lockers = await rpc<{ id: string; number: string }[]>(p, 'lockers.list', {})
  const first = lockers.find((x) => x.number === '1')!
  const [student] = await rpc<{ id: string }[]>(p, 'students.list', { filter: 'no_locker' })
  await rpc(p, 'student.assign', { studentId: student!.id, lockerId: first.id })
  await p.getByTestId('nav-lockers').click()
  const tile = p.locator(`[data-locker-id="${first.id}"]`)
  await expect(tile).toContainText('In use')

  // Reserved while a student still holds it: the tile says so, and keeps the name.
  await rpc(p, 'locker.update', { id: first.id, status: 'reserved' })
  await expect(tile).toContainText('Reserved')
  await expect(tile).toHaveAccessibleName(/^Locker 1, (?!spare).+, reserved/)
  await expect(p.getByRole('list', { name: 'Key' }).getByRole('listitem')).toHaveText([
    'In use',
    'Spare',
    'Reserved',
    'Out of service'
  ])

  const cue = p.getByTestId('scroll-cue').first()
  await expect(cue).toHaveText('More lockers to the right')
  await p.evaluate(`(() => {
    const box = document.querySelector('[data-bank]').parentElement
    box.scrollLeft = box.scrollWidth
  })()`)
  await expect(cue).toHaveText('More lockers to the left')
  await l.close()
})

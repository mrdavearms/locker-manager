import { expect, test, type Page } from '@playwright/test'
import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

// A greyed button says why, a risky one-click action asks first, and the words on
// Home are the school's own. SYNTHETIC demo school.

/** Greyed main buttons (teal, orange or red) with no visible line that says why. */
const unexplained = (page: Page): Promise<string[]> =>
  page.evaluate<string[]>(`[...document.querySelectorAll('button:disabled')]
    .filter((b) => /(^| )(bg-brand|bg-accent|bg-bad)( |$)/.test(b.className))
    .filter((b) => {
      const line = document.getElementById(b.getAttribute('aria-describedby') ?? '')
      return !line || line.getClientRects().length === 0 || line.textContent.trim() === ''
    })
    .map((b) => b.textContent.trim())`)

const rpc = (page: Page, method: string, params: unknown): Promise<unknown> =>
  page.evaluate(
    `window.api.rpc(${JSON.stringify(method)}, ${JSON.stringify(params)}).then((r) => {
      if (!r.ok) throw new Error(r.message)
      return r.value
    })`
  )

async function open(path = placeFixture(sharedFolder())): ReturnType<typeof launchApp> {
  const l = await launchApp()
  await l.page.setViewportSize({ width: 1400, height: 1000 })
  await answerNextDialog(l.app, 'open', path)
  await l.page.getByTestId('open-file').click()
  await expect(l.page.getByTestId('school-name')).toBeVisible()
  return l
}

async function archiveYear(p: Page): Promise<void> {
  await p.getByTestId('task-start-next-year').click()
  await p.getByTestId('rollover-start').click()
  await p.getByTestId('rollover-next').click()
  await p.getByTestId('rollover-next').click()
  await p.getByTestId('rollover-next').click()
  await expect(p.getByTestId('rollover-archive')).toBeDisabled()
  expect(await unexplained(p)).toEqual([])
  await p.getByTestId('rollover-confirm').fill(`start ${new Date().getFullYear() + 1}`)
  await p.getByTestId('rollover-archive').click()
  await expect(p.getByText(/has started\./).first()).toBeVisible()
  await p.getByRole('button', { name: /Move students up/ }).click()
}

test('each greyed main button has a line that says why', async () => {
  test.setTimeout(120_000)
  const l = await open()
  const p = l.page

  await p.getByTestId('nav-letters').click()
  await p.getByTestId('letters-mode-group').check()
  await expect(p.getByTestId('letters-save-pdf')).toBeDisabled()
  expect(await unexplained(p)).toEqual([])

  await p.getByTestId('nav-students').click()
  await p.getByRole('button', { name: /Exclude a homeroom/ }).click()
  await expect(p.getByRole('button', { name: 'Exclude', exact: true })).toBeDisabled()
  expect(await unexplained(p)).toEqual([])
  await p.keyboard.press('Escape')

  await p.getByTestId('nav-lockers').click()
  await p.getByRole('button', { name: /^Locker 1,/ }).click()
  await p.getByRole('button', { name: 'Out of service…' }).click()
  await expect(p.getByRole('button', { name: 'Mark out of service' })).toBeDisabled()
  expect(await unexplained(p)).toEqual([])
  await p.keyboard.press('Escape')

  // Give out lockers, then have a student leave, so there is a lock to reset.
  await p.getByTestId('open-allocate').click()
  await p.getByTestId('make-draft').click()
  await p.getByTestId('commit-allocation').click()
  await expect(p.getByTestId('allocation-done')).toBeVisible()
  const students = (await rpc(p, 'students.list', { filter: 'current' })) as {
    id: string
    locker: unknown
  }[]
  await rpc(p, 'student.release', { studentId: students.find((s) => s.locker)!.id, left: true })
  await p.getByTestId('nav-home').click()
  await expect(p.getByRole('button', { name: 'Mark as reset' })).toBeDisabled()
  expect(await unexplained(p)).toEqual([])

  await p.getByTestId('nav-lockers').click()
  await p.locator('button[data-locker-id][aria-label^="Locker 2,"]').click()
  await expect(p.getByRole('button', { name: 'Remove…' })).toBeDisabled()
  await expect(p.getByRole('button', { name: 'Remove…' })).toHaveAccessibleDescription(
    /Move or release/
  )

  await p.getByTestId('nav-home').click()
  await archiveYear(p)
  await expect(p.getByRole('button', { name: 'Move everyone up' })).toBeDisabled()
  await expect(p.getByRole('button', { name: 'Move everyone up' })).toHaveAccessibleDescription(
    /last year level/i
  )
  await l.close()
})

test('a read-only computer is told why the main buttons are greyed', async () => {
  const path = placeFixture(sharedFolder())
  const editor = await open(path)
  const l = await launchApp({ operator: 'Second Operator' })
  const p = l.page
  await p.setViewportSize({ width: 1400, height: 1000 })
  await answerNextDialog(l.app, 'open', path)
  await p.getByTestId('open-file').click()
  await expect(p.getByTestId('mode-pill')).toHaveText('Read-only')

  for (const nav of ['nav-students', 'nav-lockers', 'nav-letters']) {
    await p.getByTestId(nav).click()
    await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await unexplained(p), nav).toEqual([])
  }
  await p.getByTestId('nav-students').click()
  await p.getByRole('button', { name: /,/ }).first().click()
  await expect(p.getByTestId('give-locker')).toBeDisabled()
  expect(await unexplained(p)).toEqual([])
  await l.close()
  await editor.close()
})

test('"Move everyone up" shows the counts and asks before it runs', async () => {
  test.setTimeout(120_000)
  const l = await open()
  const p = l.page
  await archiveYear(p)
  await p.getByLabel('Last year level').selectOption('12')
  const before = await rpc(p, 'students.list', { filter: 'current' })

  await p.getByRole('button', { name: 'Move everyone up' }).click()
  const dialog = p.getByTestId('promote-confirm')
  await expect(dialog).toBeVisible()
  const text = await dialog.innerText()
  const up = /(\d+) students? (?:will )?moves? up/.exec(text)?.[1]
  const left = /(\d+) students? .*marked as left/.exec(text)?.[1]
  expect(up).toBeTruthy()
  expect(left).toBeTruthy()

  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  expect(await rpc(p, 'students.list', { filter: 'current' })).toEqual(before)

  await p.getByRole('button', { name: 'Move everyone up' }).click()
  await dialog.getByTestId('promote-accept').click()
  await expect(
    p.getByText(new RegExp(`^${up} students? moved up; ${left} students? marked as left\\.$`))
  ).toBeVisible()
  await l.close()
})

test('the error dialog does not claim that nothing changed', async () => {
  const l = await open()
  const p = l.page
  await p.getByTestId('nav-students').click()
  await p.getByRole('button', { name: /,/ }).first().click()
  await p.getByLabel('First name').fill('')
  await p.getByRole('button', { name: 'Save name' }).click()
  const dialog = p.getByTestId('error-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).not.toContainText('Nothing has been changed')
  await l.close()
})

test('Home uses the school’s own words', async () => {
  const l = await open()
  const p = l.page
  const terms = (await rpc(p, 'terms.get', {})) as Record<string, { one: string; many: string }>
  await rpc(p, 'terms.set', {
    terms: {
      ...terms,
      locker: { one: 'Cubby', many: 'Cubbies' },
      group: { one: 'Tutor group', many: 'Tutor groups' }
    }
  })
  const home = p.locator('main')
  await expect(home.getByText('Cubbies', { exact: true })).toBeVisible()
  await expect(home.getByText('Have a cubby')).toBeVisible()
  await expect(p.getByTestId('task-find-a-student')).toContainText('Cubby, tutor group and code')
  await expect(p.getByTestId('task-new-student')).toContainText('Give a cubby and a code')
  await expect(p.getByTestId('task-student-has-left')).toContainText('Free the cubby, new code')
  // The counts and the task buttons; Needs attention is worded by the main process.
  for (const part of [home.locator('dl'), home.locator('section[aria-labelledby="tasks-heading"]')])
    await expect(part).not.toContainText(/locker|homeroom/i)
  await l.close()
})

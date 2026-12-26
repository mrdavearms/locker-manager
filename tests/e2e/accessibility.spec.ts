import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import initSqlJs from 'sql.js'
import { answerNextDialog, launchApp, placeFixture, sharedFolder, type Launched } from './launch'

// SPEC.md 10, at WCAG 2.2 AA. axe-core checks every screen, dialog and panel for
// problems of ANY impact (contrast, labels, names, roles, target size). Frames are
// left out: they hold printed pages, not controls. Failures are collected, so one
// run lists them all. Every school file here is SYNTHETIC.

const Y7 = resolve('tests/fixtures/import/Student Year Level Year 7 Export - SYNTHETIC.csv')
const Y8 = resolve('tests/fixtures/import/Student Year Level Year 8 Export - SYNTHETIC.csv')

type Scheme = 'light' | 'dark'
const SCHEMES: readonly Scheme[] = ['light', 'dark']

const SCREENS = [
  ['nav-home', 'Home'],
  ['nav-students', 'Students'],
  ['nav-lockers', 'Lockers'],
  ['nav-print', 'Labels'],
  ['nav-letters', 'Letters'],
  ['nav-reports', 'Reports'],
  ['nav-history', 'History'],
  ['nav-settings', 'Settings']
] as const

type Violations = Awaited<ReturnType<AxeBuilder['analyze']>>['violations']

/**
 * True when a target is still too small once it is in the middle of the window. axe
 * counts a control half behind the bottom bar as small, though a scroll brings it clear.
 */
async function stillTooSmall(page: Page, selector: string): Promise<boolean> {
  const y = await page.evaluate<number>('window.scrollY')
  await page.evaluate(
    `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'center' })`
  )
  const r = await new AxeBuilder({ page })
    .include(selector)
    .withRules(['target-size'])
    .setLegacyMode(true)
    .analyze()
  await page.evaluate(`window.scrollTo(0, ${y})`)
  return r.violations.length > 0
}

async function problems(page: Page): Promise<Violations> {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
    .exclude('iframe')
    .setLegacyMode(true)
    .analyze()
  const out: Violations = []
  for (const v of r.violations) {
    if (v.id !== 'target-size') {
      out.push(v)
      continue
    }
    const nodes: typeof v.nodes = []
    for (const n of v.nodes)
      if (await stillTooSmall(page, n.target.map(String).join(' '))) nodes.push(n)
    if (nodes.length > 0) out.push({ ...v, nodes })
  }
  return out
}

async function check(page: Page, where: string): Promise<void> {
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await page.waitForTimeout(400)
  expect
    .soft(
      (await problems(page)).map(
        (v) =>
          `${where}: ${v.id} [${v.impact}] (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')} ${v.nodes[0]?.failureSummary ?? ''}`
      ),
      where
    )
    .toEqual([])
}

/** Animations finished, so colours are checked as people finally see them. */
const appearance = (page: Page, colorScheme: Scheme): Promise<void> =>
  page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })

async function checkBoth(page: Page, where: string): Promise<void> {
  for (const scheme of SCHEMES) {
    await appearance(page, scheme)
    await check(page, `${where} (${scheme})`)
  }
  await appearance(page, 'light')
}

async function start(
  width = 1300,
  height = 900,
  opts: Parameters<typeof launchApp>[0] = {}
): Promise<Launched> {
  const l = await launchApp(opts)
  await l.page.setViewportSize({ width, height })
  await appearance(l.page, 'light')
  return l
}

async function openFile(l: Launched, path = placeFixture(sharedFolder())): Promise<void> {
  await answerNextDialog(l.app, 'open', path)
  await l.page.getByTestId('open-file').click()
  await expect(l.page.getByTestId('school-name')).toBeVisible()
}

/** The SYNTHETIC fixture is the demo school; this copy is an ordinary school file. */
async function schoolFile(): Promise<string> {
  const path = placeFixture(sharedFolder())
  const SQL = await initSqlJs()
  const db = new SQL.Database(readFileSync(path))
  db.run("UPDATE meta SET value = '0' WHERE key = 'demo'")
  writeFileSync(path, db.export())
  db.close()
  return path
}

async function newSchool(l: Launched): Promise<void> {
  await answerNextDialog(l.app, 'save', join(sharedFolder(), 'Locker data.lockers'))
  await l.page.getByTestId('new-file').click()
  await l.page.getByLabel('School name').fill('SYNTHETIC Access College')
  await l.page.getByRole('button', { name: 'Choose where to save…' }).click()
  await expect(l.page.getByText('Set up your school')).toBeVisible({ timeout: 20_000 })
}

async function everySettingsTab(page: Page, where: string): Promise<void> {
  const tabs = page.getByRole('tablist', { name: 'Settings' }).getByRole('tab')
  await expect(tabs).toHaveCount(11)
  for (let i = 0; i < 11; i++) {
    await tabs.nth(i).click()
    await check(page, `${where}: Settings ${(await tabs.nth(i).innerText()).trim()}`)
  }
}

test('the size check still finds buttons that are too small', async () => {
  const l = await start()
  await l.page.evaluate(`(() => {
    const box = document.createElement('div')
    box.style.cssText = 'position:fixed;top:0;left:0;z-index:9999;display:flex'
    for (const name of ['One', 'Two']) {
      const b = document.createElement('button')
      b.setAttribute('aria-label', name)
      b.style.cssText = 'width:10px;height:10px;padding:0'
      box.append(b)
    }
    document.body.append(box)
  })()`)
  const small = (await problems(l.page)).find((v) => v.id === 'target-size')
  expect(small?.nodes).toHaveLength(2)
  await l.close()
})

for (const scheme of SCHEMES) {
  test(`every main screen passes the automatic WCAG 2.2 AA checks, ${scheme}`, async () => {
    test.setTimeout(300_000)
    const l = await start()
    const p = l.page
    await appearance(p, scheme)
    await check(p, 'Welcome')
    await openFile(l)
    await check(p, 'Home')
    for (const [nav, name] of SCREENS) {
      await p.getByTestId(nav).click()
      await check(p, name)
    }
    await everySettingsTab(p, scheme)
    await p.getByTestId('open-help').click()
    await check(p, 'Guide')
    await p.getByTestId('help-tour').click()
    await check(p, 'Tour')
    await p.getByTestId('tour-skip').click()
    await p.getByTestId('nav-home').click()
    await p.getByTestId('task-start-next-year').click()
    await check(p, 'Start next year')
    await p.getByTestId('rollover-start').click()
    await check(p, 'Start next year, first step')
    await l.close()
  })
}

for (const [width, height] of [
  [1300, 900],
  [900, 640]
] as const) {
  test(`Find and the side panels pass at ${width} by ${height}`, async () => {
    test.setTimeout(180_000)
    const l = await start(width, height)
    const p = l.page
    await openFile(l)

    await p.getByTestId('open-find').click()
    await checkBoth(p, 'Find, empty')
    await p.getByTestId('quick-find-input').fill('a')
    await expect(p.getByRole('option').first()).toBeVisible()
    await checkBoth(p, 'Find, results')
    await p.getByTestId('quick-find-input').fill('zzzzzz')
    await expect(p.getByText('Nothing found.')).toBeVisible()
    await checkBoth(p, 'Find, nothing found')
    await p.keyboard.press('Escape')

    await p.getByTestId('nav-lockers').click()
    await p.getByRole('button', { name: /^Locker 1,/ }).click()
    await expect(p.getByLabel('Locker 1', { exact: true })).toBeVisible()
    await checkBoth(p, 'Locker panel')

    await p.getByTestId('nav-students').click()
    await p.locator('button[data-student-id]').first().click()
    await expect(p.locator('[data-detail-panel]')).toBeVisible()
    await checkBoth(p, 'Student panel')
    await l.close()
  })
}

test('every main screen passes in a 900 by 640 window', async () => {
  test.setTimeout(300_000)
  const l = await start(900, 640)
  const p = l.page
  await checkBoth(p, 'Welcome at 900')
  await openFile(l)
  for (const scheme of SCHEMES) {
    await appearance(p, scheme)
    for (const [nav, name] of SCREENS) {
      await p.getByTestId(nav).click()
      await check(p, `${name} at 900 (${scheme})`)
    }
  }
  await l.close()
})

test('set-up passes on every step', async () => {
  test.setTimeout(240_000)
  const l = await start()
  const p = l.page
  await newSchool(l)
  for (let step = 1; step <= 8; step++) {
    await checkBoth(p, `Set-up step ${step}`)
    if (step < 8) await p.getByTestId('setup-next').click()
  }
  await l.close()
})

test('the import wizard passes on every step', async () => {
  test.setTimeout(240_000)
  const l = await start()
  const p = l.page
  await newSchool(l)
  await p.getByTestId('nav-home').click()
  await p.getByTestId('task-import-students').click()
  await checkBoth(p, 'Import, files')
  await p.getByTestId('import-file-input').setInputFiles([Y7, Y8])
  await checkBoth(p, 'Import, files chosen')
  await p.getByTestId('import-read').click()
  await expect(p.getByText(/^Recognised as/).first()).toBeVisible()
  await checkBoth(p, 'Import, columns')
  await p.getByTestId('import-next').click()
  await expect(p.getByTestId('import-problems')).toBeVisible()
  await checkBoth(p, 'Import, check')
  await p.getByTestId('import-next').click()
  await expect(p.getByTestId('import-new')).toBeVisible()
  await checkBoth(p, 'Import, compare')
  await p.getByTestId('import-apply').click()
  await expect(p.getByTestId('import-done')).toBeVisible()
  await checkBoth(p, 'Import, done')
  await l.close()
})

test('allocation and the PIN dialog pass', async () => {
  test.setTimeout(240_000)
  const l = await start()
  const p = l.page
  await openFile(l, await schoolFile())
  await p.getByTestId('nav-lockers').click()
  await p.getByTestId('open-allocate').click()
  await checkBoth(p, 'Allocate, rules')
  await p.getByTestId('make-draft').click()
  await expect(p.getByTestId('commit-allocation')).toBeVisible()
  await checkBoth(p, 'Allocate, draft')
  await p.getByTestId('commit-allocation').click()
  await expect(p.getByTestId('allocation-done')).toBeVisible()
  await checkBoth(p, 'Allocate, done')

  await p.getByTestId('nav-settings').click()
  await p.getByRole('tab', { name: 'Privacy' }).click()
  await p.getByTestId('pin-new').fill('2580')
  await p.getByTestId('pin-again').fill('2580')
  await p.getByTestId('pin-save').click()
  await expect(p.getByTestId('pin-state')).toHaveText('A PIN is set.')
  await checkBoth(p, 'Settings Privacy with a PIN')

  await p.getByTestId('open-find').click()
  await p.getByTestId('quick-find-input').fill('1')
  await p.getByRole('option').first().click()
  await p.getByTestId('show-code').click()
  await expect(p.getByTestId('pin-dialog')).toBeVisible()
  await checkBoth(p, 'PIN dialog')
  await p.getByTestId('pin-input').fill('1111')
  await p.getByTestId('pin-submit').click()
  await expect(p.getByRole('alert')).toBeVisible()
  await checkBoth(p, 'PIN dialog, wrong PIN')
  await l.close()
})

test('registration passes', async () => {
  test.setTimeout(180_000)
  const l = await start(1300, 900, { registration: 'enforce' })
  const p = l.page
  await checkBoth(p, 'Welcome, not registered')
  await p.getByTestId('register-button').click()
  await expect(p.getByTestId('registration-dialog')).toBeVisible()
  await checkBoth(p, 'Registration, form')
  await p.getByTestId('tab-key').click()
  await expect(p.getByTestId('key-input')).toBeVisible()
  await checkBoth(p, 'Registration, key')
  await p.keyboard.press('Escape')
  await openFile(l, await schoolFile())
  await expect(p.getByTestId('read-only-banner')).toContainText('not registered')
  await checkBoth(p, 'Home, not registered')
  await l.close()
})

test('read-only mode passes', async () => {
  test.setTimeout(300_000)
  const path = placeFixture(sharedFolder())
  const editor = await start()
  await openFile(editor, path)
  const l = await start(1300, 900, { operator: 'Second Operator' })
  const p = l.page
  await openFile(l, path)
  await expect(p.getByTestId('mode-pill')).toHaveText('Read-only')
  for (const scheme of SCHEMES) {
    await appearance(p, scheme)
    for (const [nav, name] of SCREENS) {
      await p.getByTestId(nav).click()
      await check(p, `Read-only ${name} (${scheme})`)
    }
    await p.getByTestId('nav-students').click()
    await p.locator('button[data-student-id]').first().click()
    await expect(p.locator('[data-detail-panel]')).toBeVisible()
    await check(p, `Read-only student panel (${scheme})`)
    await p.getByTestId('nav-lockers').click()
    await p.getByRole('button', { name: /^Locker 1,/ }).click()
    await check(p, `Read-only locker panel (${scheme})`)
  }
  await l.close()
  await editor.close()
})

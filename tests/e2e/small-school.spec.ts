import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { answerNextDialog, launchApp, sharedFolder } from './launch'
import { makeKey } from './registrationKeys'

// A small, simple school: 40 lockers, students bring their own padlocks, students
// typed in by hand, no labels and no letters. This drives the app as that school
// would, using only what exists today, and records where it gets stuck.

// Run twice: with registration off (a development copy) and enforced with a key, to
// prove the simple path is the same for a registered copy.
const variants = [
  { title: 'a small school with no locks, no import and no labels', registered: false },
  { title: 'a small school as above, on a registered copy', registered: true }
]

for (const v of variants)
  test(v.title, async () => {
    const share = sharedFolder()
    const l = await launchApp(
      v.registered ? { registration: 'enforce', computerKey: makeKey() } : {}
    )
    const p = l.page
    await answerNextDialog(l.app, 'save', join(share, 'Locker data.lockers'))
    await p.getByTestId('new-file').click()
    await p.getByLabel('School name').fill('SYNTHETIC Small Primary')
    await p.getByRole('button', { name: 'Choose where to save…' }).click()
    await expect(p.getByText('Set up your school')).toBeVisible({ timeout: 20_000 })

    // Lockers: the quick start makes one area, one bank and 40 lockers with no lock.
    await p
      .getByRole('list', { name: 'Steps' })
      .getByRole('button', { name: /Lockers/ })
      .click()
    await p.getByLabel('How many lockers?').fill('40')
    await p.getByLabel('Kind of lock').selectOption({ label: 'No lock' })
    await p.getByTestId('quick-start-add').click()
    await expect(p.getByTestId('quick-start-add')).toHaveCount(0)

    // Locks: the bank already says "No lock".
    await p.getByTestId('setup-next').click()
    await expect(p.getByText('Lock for each bank')).toBeVisible()
    await expect(p.getByText('now: No lock')).toBeVisible()

    // Click through the remaining steps and finish.
    for (const text of ['Lock code rules', 'How letters work']) {
      await p.getByTestId('setup-next').click()
      await expect(p.getByText(text).first()).toBeVisible()
    }
    await p.getByTestId('setup-next').click()
    await expect(p.getByTestId('setup-file')).toContainText('Locker data.lockers')
    await p.getByTestId('setup-next').click()
    // The Done step lists what is ticked.
    const done = p.getByTestId('setup-finish').locator('xpath=ancestor::section')
    // "School details" is ticked once the school has a name, with no logo or colour.
    await expect(done.getByText('School details')).toBeVisible()
    await expect(done.locator('li', { hasText: 'School details' })).not.toContainText(
      'can be done later'
    )
    await p.getByTestId('setup-finish').click()

    // Five students by hand, year level 5, no group.
    await p.getByTestId('nav-students').click()
    const names = [
      ['SYNTHETIC1', 'Ava', 'Syntheticone'],
      ['SYNTHETIC2', 'Ben', 'Synthetictwo'],
      ['SYNTHETIC3', 'Cleo', 'Syntheticthree'],
      ['SYNTHETIC4', 'Dev', 'Syntheticfour'],
      ['SYNTHETIC5', 'Eli', 'Syntheticfive']
    ] as const
    for (const [id, first, last] of names) {
      await p.getByTestId('add-student-open').click()
      // SMALL-SCHOOL GAP: a student ID is required, and a small school with no
      // student system has none, so it has to invent one for each child.
      await p.locator('#add-st-id').fill(id)
      await p.locator('#add-st-first').fill(first)
      await p.locator('#add-st-last').fill(last)
      // The first student types 5 under "Other…"; the rest pick it from the list.
      if (id === names[0][0]) {
        await p.locator('#add-st-year').selectOption('__other')
        await p.getByRole('dialog').getByLabel('Other year level').fill('5')
      } else {
        await p.locator('#add-st-year').selectOption('5')
      }
      await p.getByTestId('add-student-save').click()
      await expect(p.getByTestId('message-strip')).toContainText(`${first} ${last} added`)
    }

    // Give Ava a locker by hand; no code is shown and none is asked for.
    await p.getByTestId('student-search').fill('Ava')
    await p.getByRole('button', { name: /Syntheticone, Ava/ }).click()
    await p.getByTestId('give-locker').click()
    await p.getByTestId('confirm-assign').click()
    await expect(p.getByTestId('issued-dialog')).toContainText('No code to show here')
    await p.getByRole('button', { name: 'Done' }).click()
    // A locker with no lock has no code, so the panel offers no Show code button.
    await expect(p.getByTestId('show-code')).toHaveCount(0)

    // Allocate the other four with the plan the app offers, no edits.
    await p.getByTestId('nav-lockers').click()
    await p.getByTestId('open-allocate').click()
    // Nobody is a possible leaver without an import, so nothing about leavers shows.
    await expect(p.getByTestId('leavers-choice')).toHaveCount(0)
    await p.getByTestId('make-draft').click()
    await expect(p.getByText('4 students placed')).toBeVisible()
    await expect(p.getByTestId('unplaced')).toHaveCount(0)
    // No locker has a lock with a code, so the tick box is not offered.
    await expect(p.getByRole('checkbox', { name: /Issue a code/ })).toHaveCount(0)
    await p.getByTestId('commit-allocation').click()
    await expect(p.getByTestId('allocation-done')).toContainText('4 lockers given out')
    await p.getByRole('button', { name: /See the lockers/ }).click()

    // The Lockers screen: 5 in use, 35 spare.
    await expect(p.getByText('40 lockers · 5 in use · 35 spare')).toBeVisible()

    // What Home says now.
    await p.getByTestId('nav-home').click()
    const gs = p.getByTestId('getting-started')
    await expect(gs).toBeVisible()
    await expect(gs).toContainText('3 of 5 done')
    await p.getByTestId('not-used-labels').click()
    await expect(gs).toContainText('4 of 5 done')
    await p.getByTestId('not-used-letters').click()
    // All five steps are done, so the list goes.
    await expect(p.getByTestId('getting-started')).toHaveCount(0)
    await l.close()
  })

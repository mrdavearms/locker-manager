---
name: verify
description: End-to-end check of a Locker Manager change in the real built app before saying it is done. Use after any change to a screen, the data file, imports, allocation, codes, labels, letters, PDFs, registration, packaging or the updater, and whenever Dave asks to verify, check or prove a change works. It builds the app, runs the matching end-to-end tests, runs the app's own self-test, looks at a screenshot of the changed screen, and reports the evidence. Never report such a change as done without it.
---

# Verify a change in the built app

Unit tests check the pure core. They cannot see a screen that does not open, a
button that does nothing, a PDF that comes out blank or an update that will not
install. Schools install this app and update it automatically, so the bar for
"done" is the evidence below, from this turn's tool output.

Everything here runs locally and costs nothing: no paid services, no GitHub
release downloads (they count as installs, see CLAUDE.md Gotchas).

## 1. Build, then the fast checks

```bash
npm run check   # lint, format, type-check, unit tests (about 20 seconds)
npm run build   # end-to-end tests drive the BUILT app in out/, never the source
```

A stale `out/` folder tests the old code. Always build after the last edit.

## 2. Run the end-to-end tests for what changed

Run single files with `npx playwright test tests/e2e/<name>.spec.ts`. Pick from
this table; when in doubt, run the whole suite (`npm run test:e2e`, about 3
minutes, 60 tests). Run long runs in the background and write the log to a file.

| Change touches | Run |
| --- | --- |
| Any screen or shared component | the spec for that screen, plus `smoke` and `accessibility` |
| Students, groups, adding by hand | `add-student`, `student-group`, `import` |
| Lockers, allocation, codes, out of service | `allocate`, `out-of-service`, `privacy` |
| Labels, letters, any PDF or print | `labels`, `letters` (then open the PDF, step 4) |
| Data file, saving, edit lock, backups, migrations | `datafile`, `open-backup`, `history`, `unsaved-close`, and the unit tests in `tests/unit/file/` and `tests/unit/db/` |
| Set-up, first run, tour, Home list | `setup`, `onboarding`, `small-school` |
| Year rollover or resets | `rollover`, `resets` |
| Registration | `registration` |
| Start-up, recovery page, messages | `startup-failure`, `messages`, `smoke` |
| Anything a small school uses | `small-school` always (decision 23: it must keep passing) |
| Updater (`src/main/update/`) | `npm run test:electron`, then `npm run proof:mac` (step 5) |
| Packaging (`electron-builder.yml`, fonts, workers, sql.js) | `npm run dist:dir`, then the self-test (step 3) |

A new behaviour needs a new or changed assertion in a spec, not only a passing
run of the old ones. Never weaken an existing assertion to make a change pass.

## 3. Self-test the app

The release workflow runs this on every installer. Run it on the project folder
after building:

```bash
npx electron . --self-test --user-data-dir="$(mktemp -d)"; echo "exit $?"
```

Exit 0 means the database engine, demo school, window files, import reader and
fonts all loaded. After `npm run dist:dir`, run the packaged copy instead:
`"release/mac-arm64/Locker Manager.app/Contents/MacOS/Locker Manager" --self-test --user-data-dir="$(mktemp -d)"`
(`dist:dir` on this Mac writes `release/mac-arm64`; releases build `mac-universal`).

## 4. Look at the changed screen

Passing tests do not prove a screen looks right. For any visible change:

1. Write a throwaway spec at `tests/e2e/_verify.spec.ts` (git ignores it). Use
   the helpers in `tests/e2e/launch.ts`:

   ```ts
   import { expect, test } from '@playwright/test'
   import { answerNextDialog, launchApp, placeFixture, sharedFolder } from './launch'

   test('screenshot for verify', async () => {
     const l = await launchApp()
     await answerNextDialog(l.app, 'open', placeFixture(sharedFolder()))
     await l.page.getByTestId('open-file').click()
     await l.page.getByTestId('nav-lockers').click() // nav-home, -students, -lockers, -print, -letters, -reports, -history, -settings
     await expect(l.page.getByRole('heading', { level: 1 })).toHaveText('Lockers')
     await l.page.screenshot({ path: '<scratchpad>/verify-1.png', animations: 'disabled' })
     await l.close()
   })
   ```

   Wait for the new screen's heading, and keep `animations: 'disabled'`: without it the
   side menu is caught mid-change, with two items half highlighted.

   The fixture is the SYNTHETIC demo-shaped school. Never open a real school file.
2. Run it with `npx playwright test tests/e2e/_verify.spec.ts`, then read each
   PNG with the Read tool. Check the change shows, the words use the school's
   terminology, nothing is cut off, and no code is shown unmasked (decision 15).
3. For labels, letters or reports, save the PDF to the scratchpad with
   `answerNextDialog(l.app, 'save', path)` and read it. Letters must stay one page.
4. Delete `tests/e2e/_verify.spec.ts` when finished.

Dark mode, Windows and a real printer cannot be checked here. Say so.

## 5. Updater changes only

`npm run proof:mac` builds a copy and proves it updates itself twice in a row
from a local web server (port 8765). It takes several minutes; run it in the
background. If port 8765 is busy (Dave's Redaction Tool backend), stop and say
so; the script names the program holding it. Changes to the updater also need
Dave's approval before they ship (CLAUDE.md, "Stop and ask Dave first").

## 6. Report

Report only what this turn's tool output shows:

```
Verify, <date>, commit <sha> (built after the last edit: yes)
Checks: npm run check passed (<n> unit tests)
End-to-end: <specs run>: <n> passed, <n> failed
Self-test: exit 0 | exit 1 (<failed check>)
Screens: <what each screenshot or PDF showed>
Updater proof: passed | not needed | not run (<why>)
Not covered: <Windows, dark mode, real printer, paper, ...>
Verdict: PASSED | FAILED
```

If anything failed, the change is not done. Say what failed. A test that fails
once and passes on a re-run is a finding, not a pass: report it.

Tests with fixed waits that could turn flaky (`labels.spec.ts` 1 second before
the golden screenshot, `accessibility.spec.ts` 400 ms, `macInstallScript.test.ts`
500 ms): if one fails, replace the wait with a wait for the real condition.

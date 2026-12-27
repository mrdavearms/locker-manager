# Locker Manager: excellence plan (draft for Dave's approval, 26 Dec 2026)

Base: `main` at ef14b4b (v0.13.4 plus one unpushed README commit). Nothing has been changed yet.
Coordinator: this session. Written to the `sonnet-build` rule: each task has Files, Done when, and
Decisions already made.

## What excellent looks like for this app

- A school never loses work, even when the shared folder drops out, and the log explains any fault
  without naming a student or showing a code.
- A new office person can import, allocate, issue codes and print without the guide, by mouse or by
  keyboard alone, and the start-of-year job (leavers out, new students in) takes minutes.
- Codes stay private by the existing rules, with no easy way around the PIN.
- Every screen follows one written design system ("Enamel and steel"), in light and dark.
- Every claim above is backed by a test that runs on GitHub's Windows and Mac machines.

## Hard limits (unchanged from Dave's brief, plus this repo's own)

Never without Dave's approval of that specific action: push or merge to `main`; create or push a
`v*` tag; run `scripts/release.sh` or `rollout.yml`; deploy the registration service or the
website; change live data; delete Dave's files, discard uncommitted work, force push or rewrite
history; spend money (limit agreed: A$0); email or message a real person; touch a password or key;
weaken security or widen permissions; use Dave's signature.

Files this plan will NOT edit (they go on the "Waiting on Dave" list instead):
`src/main/update/**`, `.github/workflows/release.yml`, `update-proof.yml`, `rollout.yml`,
`scripts/release.sh`, `scripts/update-proof/**`, `electron-builder.yml`,
`src/main/db/migrations/**`, `src/main/registration/**`, `registration-service/src/**`,
`src/main/managed.ts`, `resources/build/icon.*`, and the printed layout of letters and labels.
No task may add a migration or change the data-file format, `file_id`, `managed.json` or
`registration.key`. A task that finds it needs one stops and records it.

## Proposed `## High-risk files` list (to add to CLAUDE.md in Task 1)

A task that changes one of these is never given to Sonnet, and the branch gets `/security-review`.

- Updates and releases: `src/main/update/**`, `.github/workflows/release.yml`, `update-proof.yml`,
  `rollout.yml`, `scripts/release.sh`, `scripts/update-proof/**`, `electron-builder.yml`
- The data file: `src/main/db/migrations/**`, `src/main/db/db.ts`, `src/main/db/migrate.ts`,
  `src/main/db/schemaGuard.ts`, `src/main/file/**`, `src/main/fileService.ts`,
  `src/main/restoreRecord.ts`, `src/main/practice.ts`, `src/main/rpc/registry.ts`
- Records that free lockers or change who holds what: `src/main/repos/assignments.ts`,
  `src/main/repos/rollover.ts`, `src/main/repos/locations.ts`
- Code privacy: `src/main/privacy.ts`, `src/main/prefs/preferences.ts`, `src/main/codes/**`,
  `src/main/repos/codes.ts`, `src/main/portable/workbook.ts`
- Registration: `src/main/registration/**`, `registration-service/**`,
  `scripts/registration-make-key.mjs`
- The app's outer wall: `src/preload/**`, `src/shared/channels.ts`, `src/main/managed.ts`,
  `src/main/signing.ts`, `src/main/render/guard.ts`
- The guard itself: `scripts/check-no-student-data.mjs`

## How the work runs

- Restore point: local branch `backup/pre-excellence` at ef14b4b (a branch, not a tag).
- Integration branch: `excellence/integration`, cut from local `main`. Never work on `main`.
- At most TWO builders at a time, each in its own git worktree cut from the integration branch.
- Models: coordinator on the session model. High-risk tasks: `general-purpose` on Opus. Clearly
  specified tasks: `plan-builder` (Sonnet). Mechanical jobs: Haiku. Named on every dispatch.
- Each worktree runs `npm ci` first. Local checks per task: `npm run check` plus the matching
  end-to-end spec only. End-to-end tests drive the BUILT app, so every `npx playwright test`
  below means `npm run build && npx playwright test ...`.
- The full suite on Windows and Mac needs GitHub. The repository is PUBLIC, so a draft pull
  request would publish the branch, including this plan. That needs Dave's explicit yes
  (question at the end). Without it, only the Mac is tested, locally. The committed plan and
  notes describe fixes in neutral words and do not list unfixed security weaknesses.
- Never run `npm run proof:mac` (updater is untouched).
- For each bug: a test that fails first, then the fix. A task never edits a test that judges it.
- Reviews: each task's own "Done when"; a fresh Opus reviewer for streams A and B when they are
  integrated (they touch High-risk files); then one `/code-review` at high effort and one
  `/security-review` on the whole branch. At most three fix rounds, then hand back.
- Decisions, progress and "Waiting on Dave" live in `docs/superpowers/plans/2026-12-26-excellence/`.
- If blocked: three different approaches, then record it and move on. If a permission is refused:
  no workaround; use a permitted alternative or add it to "Waiting on Dave".

Waves (no two running tasks share a file):

| Wave | Builder 1 | Builder 2 |
|---|---|---|
| 0 | Tasks 1 to 4 (coordinator, one at a time) | |
| 1 | Stream A: Tasks 5 to 7 (Opus) | Stream D foundation: Tasks 20, 21 (Sonnet) |
| 2 | Stream B: Tasks 8 to 11 (Opus) | Task 22 screen pass 1 (Sonnet) |
| 3 | Stream C: Tasks 12 to 19 (Sonnet) | Tasks 24, 30 site and CI (Sonnet) |
| 4 | Stream E: Tasks 26 to 28 (Opus) | Task 25 icon proposal (Sonnet) |
| 5 | Task 23 screen pass 2 (Sonnet) | Task 32 documents (Sonnet) |
| 6 | Task 31 lint rules (Opus, alone) | |
| 7 | Task 33 finish, then stretch | |

---

## Stage 0: foundations

### Task 1: Record the plan and the rules in the repository
Goal: any later session can resume from the repository alone.
Files: `docs/superpowers/plans/2026-12-26-excellence/{plan,decisions,progress,waiting-on-dave}.md`,
`CLAUDE.md`.
Done when: Check: the four files exist on `excellence/integration`; `CLAUDE.md` has a
`## High-risk files` section and the corrections below. Run: `npm run format:check` and
`npm run check:no-student-data`. Expected: both pass.
Decisions already made: CLAUDE.md corrections are facts only: handlers are spread over six files,
not one; the preload is hand-written, not generated; about 63 channels exist besides `rpc`;
`resources/` holds `build/` and `fonts/` only; `tests/` also has `crash/`, `electron/`,
`renderer/`; four Dependabot alerts (84, 85, 86, 88) opened after the 8 Dec triage.

### Task 2: Clean install and a baseline that can be trusted
Goal: local `node_modules` is stale (Electron 44.5.1 installed, lockfile says 44.9.1), and the
26 Dec local run had 10 timeouts under load. Get a true baseline before changing code.
Files: none tracked (`node_modules` only).
Done when: Run: `npm ci` then `npm run check` then `npm run build` then
`npx electron . --self-test --user-data-dir="$(mktemp -d)"`. Expected: installed Electron is
44.9.1; check passes with 633 tests; self-test exits 0.
Decisions already made: if tests still time out because the Mac is busy, do not raise limits and
do not re-run until green. Record it and rely on the draft pull request's run on GitHub.

### Task 3: Security patch updates
Goal: close the reachable papaparse flaw and the two development-only vite alerts.
Files: `package.json`, `package-lock.json`.
Done when: Run: `npm ls papaparse vite` and `npm run check`. Expected: papaparse 5.7.1 or later,
vite at the patched in-range version, check passes.
Decisions already made: in-range patch updates only, no major versions. The registration
service's own vite alert (85) and dismissing alert 84 (unzipper, not reachable) go on
"Waiting on Dave"; that folder is not touched.

### Task 4: Before-evidence: screenshots and a speed baseline
Goal: prove before and after.
Files: new `tests/perf/**`, `vitest.perf.config.ts`, `scripts/screens.mjs` (or a spec under
`tests/e2e/`), `package.json` scripts `perf` and `screens`.
Done when: Run: `npm run screens`. Expected: PNGs of Welcome, Home, Students, Lockers, Labels,
Letters, Reports, History, Settings in light and dark, plus Students at 900 by 640, written to a
folder git ignores. Run: `npm run perf`. Expected: a JSON file with median-of-5 times for open,
one write, save, students list, lockers list, allocation and export at 228, 2,000 and 3,000
SYNTHETIC students. `npm test` does not run the perf suite.
Decisions already made: synthetic data only, each generator carrying the SYNTHETIC marker. No
pass or fail thresholds yet; this is a measuring tool.

---

## Stream A: file safety and logging (Opus; High-risk files)

Owns: `src/main/file/**`, `tests/unit/file/**`, `src/main/rpc/registry.ts`,
`tests/unit/rpc/**`, the quit-dialog wording in `src/main/fileService.ts`.

### Task 5: Closing on a dead shared folder never loses the changes
Goal: reliability finding F1. On close with unsaved changes, the shared-folder backup is awaited
with no limit before the local one, so a force-quit leaves no backup.
Files: `src/main/file/session.ts`, `tests/unit/file/session.test.ts`.
Done when: a new test using an `FsPort` where every call under the shared folder never resolves
shows `close()` finishing and the local backup existing; it fails before the fix and passes
after. Run: `npx vitest run tests/unit/file` and
`npx playwright test tests/e2e/unsaved-close.spec.ts tests/e2e/datafile.spec.ts`. Expected: pass.
Decisions already made: write the local backup as soon as the first save attempt fails, BEFORE
the "not saved" dialog, so a backup exists while the dialog is open. Everything after that
(shared backup, lock release) shares ONE 20-second budget (`saveWaitMs`), not 20 seconds each.
Where the lock is lost: if both backups fail, keep this computer's database in memory, stop
`editTick` and `readOnlyTick` from calling `replaceInMemory`, show a problem message, and make
sure "Close anyway" still closes; test all four. Add a test that a lock release which timed out
and finishes later cannot delete the lock of a file reopened in the same app run. Edit-lock
timings (60 seconds, 10 minutes) do not change. Backup file names and formats do not change.

### Task 6: The log can explain a school's problem
Goal: findings F3 and architecture 5. `session.ts` logs nothing, and the rpc registry hides real
bugs as ordinary refusals.
Files: `src/main/file/session.ts` (a `log` port in `SessionDeps`), `src/main/fileService.ts`
(wiring only), `src/main/rpc/registry.ts`, tests.
Done when: tests with an injected logger show lines for: save step and error code on failure,
conflict entered, lock acquired, lost and taken over, backup failure, migration from and to. A
test asserts no log line contains a student name, student ID or code from the fixture. A thrown
TypeError inside a handler is logged with its stack and the user sees a generic message; a plain
`Error` shows its own message as now. Run: `npm run check`. Expected: pass.
Decisions already made: behaviour is otherwise unchanged. No new error class and no change to
the roughly 25 files that throw refusals: plain `Error`s, including SQLite trigger messages such
as "That locker is already full.", are still shown unchanged. Only TypeError, RangeError,
ReferenceError and SyntaxError become a generic message with the stack logged. Never log a plain
`Error`'s message (some carry names or student IDs): log the method and the error class only. Error codes (ENOSPC, EPERM, EIO) are logged and the save-failed wording names
"disk full" and "no permission" plainly.

### Task 7: Restore and "Keep mine" edge cases
Goal: findings F7 and F8.
Files: `src/main/file/session.ts`, tests.
Done when: a test where carry-forward throws after a restore starts shows memory and disk still
agreeing and no false conflict on the next change (fails first). A test shows "Keep mine" against
a file migrated by a newer app is refused with the existing newer-version wording. Run:
`npx vitest run tests/unit/file` and `npx playwright test tests/e2e/open-backup.spec.ts`.
Expected: pass.
Decisions already made: prepare the restored database fully, then swap. For F8, refuse and
explain; do not overwrite a newer-format file from an older app. Write new wording for this
case that points to "Keep theirs"; the existing newer-version text ("open for viewing only") is
untrue while a conflict is showing.

## Stream B: code privacy and safer imports (Opus; High-risk files)

Owns: `src/main/privacy.ts`, `src/main/prefs/**`, `src/main/portable/workbook.ts`,
`src/main/import/**`, `src/shared/rpc.ts` (import result type only),
`src/renderer/src/import/ImportWizard.tsx` (the truncation warning only),
`scripts/check-no-student-data.mjs`, matching tests.

### Task 8: The PIN wrong-try limit survives closing the file or the app
Files: `src/main/privacy.ts`, `src/main/prefs/preferences.ts`, tests.
Done when: a test enters wrong PINs up to the limit, closes and reopens the file and restarts the
session object, and is still locked out (fails first). Run: `npx vitest run tests/unit` (privacy
tests) and `npx playwright test tests/e2e/privacy.spec.ts`. Expected: pass.
Decisions already made: keep the count per `file_id` in this computer's `preferences.json`, NOT
in the school's file, so the data-file format does not change. Existing limit and wait times
stay. Deleting that file or using another computer resets the count; that is accepted (today a
restart does). A stored wait is capped at 30 seconds from now, so a clock change cannot lock
anyone out. Never store the unlocked state. A failed preferences write is caught, not thrown.

### Task 9: The "no codes" whole-file export carries no PIN hash
Files: `src/main/portable/workbook.ts`, tests in `tests/unit/portable.test.ts` (new test only).
Done when: a new test exports without codes and finds no `privacy` setting in the workbook; a
rebuild from that workbook opens with no PIN set and no codes (fails first). Run:
`npx vitest run tests/unit/portable.test.ts`. Expected: pass.
Decisions already made: an export WITH codes keeps today's behaviour.

### Task 10: Imports say when rows were cut off; pasted tables are parsed safely
Files: `src/main/import/parse.ts`, `src/main/import/session.ts`, `src/main/import/parseInWorker.ts`,
`src/main/import/analyse.ts`, `src/main/rpc/studentHandlers.ts`, `src/shared/importTypes.ts`,
`src/shared/rpc.ts`, `src/renderer/src/import/ImportWizard.tsx`, tests,
`tests/fixtures/import/` (SYNTHETIC only).
Done when: 20,001-row SYNTHETIC files in CSV, XLSX and XLS each produce a `truncated` flag and
the wizard shows a warning that says how many rows were read (fails first); exactly 20,000 rows
gives no warning. Pasted text is parsed through the same
worker with the same limits. Run: `npx vitest run tests/unit/import.test.ts` and
`npx playwright test tests/e2e/import.spec.ts`. Expected: pass.
Decisions already made: when truncated, the MAIN process returns no possible leavers and
ignores `markMissing` for that import, whatever the window sends, and the school's saved
"whole school" option is left as it was. The wizard says why.

### Task 11: The student-data guard covers more file types
Files: `scripts/check-no-student-data.mjs`, its test if one exists (new cases only).
Done when: Check: staging a file named `x.tsv`, `x.xlsm`, `x.docx`, `x.db`, `x.sqlite` or `x.zip`
outside the allowed folders makes `npm run check:no-student-data` fail; the current tree passes.
Decisions already made: only add types; never loosen a rule.

## Stream C: accessibility and ease of use (Sonnet)

Owns: `src/renderer/src/**` screens (not `styles.css` tokens, not `components/` built in Task 21
except where named), `tests/e2e/accessibility.spec.ts`, new `tests/e2e/keyboard.spec.ts`.
Target: WCAG 2.2 level AA (Web Content Accessibility Guidelines).

### Task 12: Commas can be typed in allocation "Year levels" and "Groups"
Files: `src/renderer/src/lockers/AllocateScreen.tsx`, `tests/e2e/allocate.spec.ts` (new test).
Done when: a new test types `7, 8` and the field shows `7, 8` and allocates both (fails first).

### Task 13: The import header row can be chosen by keyboard
Files: `src/renderer/src/import/ImportWizard.tsx`, `tests/e2e/import.spec.ts` (new test).
Done when: a new test picks a different header row using only Tab, arrow keys and Enter; warning
and error rows use different icons and words.

### Task 14: The locker grid works by keyboard and screen reader
Files: `src/renderer/src/screens/LockersScreen.tsx`, `tests/e2e/keyboard.spec.ts`.
Done when: each bank is one Tab stop with arrow keys moving between lockers; each tile's name
gives number, state and, where set, "accessible" and "out of service"; an out-of-service locker
shows a visible marker besides colour; the selected tile exposes `aria-pressed`. The new keyboard
test and `accessibility.spec.ts` pass.
Decisions already made: no code is ever part of a tile's name or tooltip.

### Task 15: Locker and student detail panels open where the person is
Files: `LockersScreen.tsx`, `StudentsScreen.tsx`, tests.
Done when: at 900 by 640 a click on a locker or student opens the panel in view, focus moves to
its heading, Escape closes it and focus returns to the tile or row (tested at 900 by 640 and
1440 by 900).

### Task 16: Greyed buttons say why; risky one-click actions confirm
Files: `LettersScreen.tsx`, `LockersScreen.tsx`, `LockerActions.tsx`, `StudentsScreen.tsx`,
`RolloverScreen.tsx`, `App.tsx` (error dialog), `TaskGrid.tsx`, `HomeScreen.tsx`.
Done when: Check (by test): each disabled primary action has a visible one-line reason; "Move
everyone up" shows a confirmation with counts before it runs; the error dialog no longer claims
"Nothing has been changed" for multi-step actions; `TaskGrid` and Home take their words from
`useTerms()` (a test with changed terminology passes).
Decisions already made: wording in plain Australian English, sentence case, no blame.

### Task 17: Changes are announced and focus is managed
Files: `App.tsx`, `components/QuickFind.tsx`, `components/StatusBar.tsx`, `components/Field.tsx`,
tab lists in `SettingsScreen.tsx` and `StudentsScreen.tsx`.
Done when: a skip link reaches main content; changing screen moves focus to the new heading; save
status is a polite live region; Find results use `aria-activedescendant`; field hints are linked
with `aria-describedby`; tab lists move with arrow keys. Keyboard test covers each.

### Task 18: Contrast and small-window fixes
Files: `styles.css` (values only, after Task 20), `AllocateScreen.tsx`, `RolloverScreen.tsx`,
`StudentsScreen.tsx`, `onboarding/Tour.tsx`.
Done when: a unit test computes contrast for every text and control-border pair in light and dark
from the tokens and all meet 4.5:1 (text) and 3:1 (controls, focus ring); tour dots are at least
24 by 24 pixels; the sticky footer never covers a focused control (scroll padding set).

### Task 19: The accessibility test covers what it missed
Files: `tests/e2e/accessibility.spec.ts`.
Done when: axe runs with WCAG 2.2 A and AA tags on: import wizard, allocate, set-up, registration,
PIN dialog, Find, side panels, read-only mode, every Settings tab, in light and dark, and at
900 by 640. No rule is disabled, and the spec's filter that drops moderate and minor results is
removed. Expected: zero violations of any impact; a violation the builder cannot fix is listed
for the coordinator, never filtered out.
Decisions already made: this task ADDS coverage; it may not remove or weaken an existing check.

## Stream D: visual design, "Enamel and steel" finished (Sonnet)

Principles: one enamel panel per screen; stencil for locker numbers and counts only; warm paper,
hairlines, almost no shadow; calm density (12 or more table rows visible at 1200 by 768); orange
for focus, selection and the dial only. All three typefaces are already bundled. No new package.

### Task 20: Design tokens and the written design system
Files: `src/renderer/src/styles.css`, new `docs/design-system.md`.
Done when: tokens exist for the type scale (12, 13, 14, 15.5, 18, 22, 28, 38), spacing (4, 8, 12,
16, 24, 32, 48), radii (6, 10, 16, 28, full), motion (120, 200, 360 ms, one easing), locker state
colours and ten group colours, each with a dark pair; existing colour values are kept. The
design-system document states the component rules. `npm run check` passes and the Task 4
screenshots show no unintended change.

### Task 21: Shared components in the house style
Files: `src/renderer/src/components/**` (Button, Field, Modal, new EmptyState, Skeleton,
DataTable, branded radio, checkbox and select).
Done when: radios, checkboxes and selects use brand colours in light and dark (screenshot);
`EmptyState` and `Skeleton` exist, with any pure logic tested in `tests/renderer/*.test.ts`
(Vitest picks up `.test.ts` only, and there is no DOM test set-up; do not add one); Modal has the 200 ms
scale-and-fade and still honours reduced motion; `accessibility.spec.ts` passes.

### Task 22: Screen pass 1 (Home, Settings, History, Letters, Reports, Welcome)
Files: those screens only.
Done when: Home shows at least two rows of tasks at 1200 by 768; Settings uses a left sub-menu,
no wrapped tabs, keeping the `tablist` and `tab` roles and the same names (five e2e specs find
them by role); "Loading…" text is replaced by Skeleton and bare messages by EmptyState on these
screens; Reports' selected row uses `--color-selected`; one primary button per view. Screenshots
before and after are saved; smoke and accessibility specs pass.

### Task 23: Screen pass 2 (Students, Lockers, Allocate, Import)
Files: those screens only (after Streams C and E have finished with them).
Done when: Students shows 12 or more rows at 1200 by 768 using `DataTable`; locker tiles carry a
state stripe plus the state word; the legend is readable; a bank wider than the window shows a
scroll cue; the Allocate pastel colours come from tokens and adapt in dark mode; the stencil "4"
is checked at tile size and, if it still reads as "4.", tile numerals fall back to the heading
face. Screenshots saved; all e2e specs for these screens pass.
Decisions already made: no row virtualisation in this task.

### Task 24: Website matches the app
Files: `site/index.html`, `site/register/index.html` (fonts and styling only), `site/` assets.
Done when: fonts are served from the site itself, no request goes to Google Fonts (grep shows no
`fonts.googleapis.com`), and the stencil face matches the app's.
Decisions already made: no change to the registration form's fields, checks or privacy wording.
Nothing reaches the live website until Dave merges to `main`.

### Task 25: A teal app icon, as a proposal only
Files: new `docs/design/icon-proposal/` (SVG and PNG previews). NOT `resources/build/`.
Done when: Check: three sizes (16, 64, 512) rendered beside the current icon in one preview image.

## Stream E: features Dave chose by default (leavers, padlocks)

### Task 26: Leavers at the start of the year (Opus: touches `assignments.ts`)
Goal: last year's leavers can be allocated lockers, and clearing them is one at a time.
Files: `src/main/repos/students.ts`, `src/main/repos/assignments.ts`, `src/shared/rpc.ts`,
`src/main/rpc/studentHandlers.ts`, `src/main/rpc/lockerHandlers.ts`, `StudentsScreen.tsx`, `AllocateScreen.tsx`,
`RolloverScreen.tsx`, tests, `docs/user-guide.md`.
Done when: tests (failing first) show: possible leavers are left out of allocation by default with
a visible count and a switch to include them; "Mark all as left" on the Possible leavers tab asks
for confirmation with the count, runs as one history entry and can be undone; a student with no
locker can be marked "Has left" from their panel; freeing a held locker flags its lock for a new
code exactly as the single action does today. Run: `npx vitest run` for the touched repos and
`npx playwright test tests/e2e/rollover.spec.ts tests/e2e/small-school.spec.ts
tests/e2e/allocate.spec.ts`. Expected: pass.
Decisions already made: no migration; uses the existing `not_in_import_since` flag and `active`
column. Filter possible leavers only in `draftAllocation`, not in `engineInputs` (which also
feeds `suggestLocker` and `lockerFitsPlan`). The include switch is a request parameter, not part
of the saved allocation plan. "Mark all as left" sends the listed student IDs, because a
conflict merge replays the parameters on another version of the file. The small-school path
must not gain a step.

### Task 27: Record a fixed-code padlock (pull request 10 brought forward; Opus)
Files: as pull request 10 (`LockerActions.tsx`, `LockersScreen.tsx`, `lockerHandlers.ts`, its
unit test and `tests/e2e/fixed-padlock.spec.ts`).
Done when: the commit is cherry-picked onto the integration branch, conflicts resolved, and
`npm run check` plus `npx playwright test tests/e2e/privacy.spec.ts
tests/e2e/fixed-padlock.spec.ts` pass.
Decisions already made: keep the branch's behaviour exactly, which records Dave's decision of
18 Oct 2026: typing a code in is not a reveal, but edit mode and the PIN apply. Pull request 10
itself is left open for Dave to close.

### Task 28: Replace this lock (Opus)
Goal: a lost, cut or swapped padlock on one locker: new kind, serial and code.
Files: `src/main/repos/locks.ts` or `codes.ts`, `src/main/repos/keys.ts`,
`src/main/repos/locations.ts`, `src/main/reports/build.ts`, `lockerHandlers.ts`,
`src/shared/rpc.ts`, `LockerActions.tsx`, tests.
Done when: tests show a lock replaced on one locker with the old one marked lost or broken, the
change in history, and code uniqueness kept (codes only change through `writeCode`).
Decisions already made: no migration is needed (lock status already allows lost, broken and
retired). Insert a NEW lock row and keep the old row's `locker_id`, so a with-codes export still
logs the old code. Make `keys.ts` and `archiveLocker` ignore non-current locks. Close the old
code's history using only the existing reason values. Codes reach the screen only through
`shownCode`. If any of this turns out to need a schema change, STOP and move the task to
"Waiting on Dave" with the reason.

## Stream G: engineering health

### Task 30: Faster, wider continuous integration (CI, the automatic checks on GitHub)
Files: `.github/workflows/ci.yml`, `tsconfig.node.json` (include `tests/crash`),
`vitest.config.ts` (coverage report, no failing threshold).
Done when: e2e jobs no longer wait for the checks job; the draft pull request's run is green on
Windows and Mac. No change to release or proof workflows.

### Task 31: Lint catches forgotten awaits (run alone, last)
Files: `eslint.config.js`, then fixes across `src/main/**` outside the not-to-edit list.
Done when: typed linting is configured and `no-floating-promises` and `no-misused-promises` are
on for `src/main`, switched off in `eslint.config.js` for the not-to-edit folders
(`src/main/update`, `src/main/registration`), whose hits are listed for Dave. `npm run check`
passes. Because this edits High-risk files after their review, the builder is Opus and Stream
A's files are reviewed again afterwards.
Decisions already made: a fix adds a missing `await` or an explicit `void` with a comment; it
never changes what the code does. Anything that would change behaviour is listed, not fixed.

### Task 32: Documents match the app
Files: `docs/user-guide.md`, `docs/it-guide.md`, `README.md`, `site/index.html` (feature wording
only), `src/shared/guideLinks.ts`, CLAUDE.md "Current status".
Done when: every feature and wording change above is in the user guide; the IT guide gains
shared-folder permission advice, a note to create and lock `C:\ProgramData\Locker Manager\`, and
the 20,000-row limit; README's "history cannot be edited" says "within the app"; the useful
content of pull request 8 is brought forward; the guide-links unit test passes.
Decisions already made: version numbers are not changed (no release is made).

## Finish

### Task 33: Prove it, review it, report it
Done when: (1) the draft pull request's full run is green on Windows and Mac; (2) `npm run check`,
the full e2e suite and the self-test pass locally on a quiet machine, or the report says plainly
that only GitHub's run was trusted; (3) `/code-review` at high effort and `/security-review` have
run and their findings are fixed or listed (three rounds at most); (4) after-screenshots and
after-speed numbers are saved beside the before set; (5) the final report gives: what changed,
proof, decisions, known weaknesses, "Waiting on Dave" in order, how to try, release and undo, and
next steps.

## Stretch work (only after Task 33's first three points are met; same rules)

S1 Locker notes field, shown on the Lockers by bank report (no migration: column exists).
S2 "Previous holders" on locker and student panels, from history, no codes.
S3 Letters screen: cancel stale checks, cache by revision, include only used pictures per chunk.
S5 Whole-file export asks where to save first and shows "this can take a minute" (from PR 9).
S6 Undo snapshots compressed.
S4 A "Hide codes now" button (calls the existing `privacy.lock`).

Moved to "Waiting on Dave" on the senior review's advice, not built: a forgotten-PIN reset
(changes code privacy) and one queue for open, close, takeover and restore (restructures the
riskiest code). Each gets a written proposal only.

## Recommended NOT to build

Bonds or fees; cloud sync, accounts or a phone app; emailing or texting codes; direct Compass or
Sentral links; a floor-plan designer; a custom report builder; a multi-campus mode; a maintenance
ticket system; passphrase encryption; more settings; a new visual identity; row virtualisation
before it is measured as needed.

## Risks and assumptions

- Stream A changes the save and close path. Mitigation: failing test first, Opus builder, fresh
  Opus review, full e2e on two systems, and nothing ships without Dave.
- Visual work can break a screen without failing a test. Mitigation: screenshots before and after.
- The Mac is shared with other sessions; local timing is unreliable. Mitigation: GitHub's run.
- Assumption: "phone sizes" in the brief does not apply (desktop app). A small window (900 by
  640) and 200% text are checked instead.
- Assumption: the other LockerManager session stays stopped.
- Not covered by this plan: Windows by hand, real paper, a school proxy, signing.

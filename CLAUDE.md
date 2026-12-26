# CLAUDE.md: Locker Manager

Working notes for Claude Code: what still shapes day-to-day work here. Build history and the
full wording of past decisions are in docs/history.md. Read SPEC.md before a non-trivial
change; section 15 ("Lessons from the real WHS deployment") lists hard requirements that
came from the real school, so they are easy to break by inference.

_Last updated: 10 December 2026 (history moved to docs/history.md; decisions cut to the rule and its reason)._

## What this is

Locker Manager is a free, open-source desktop app (Windows and macOS) that schools use to
manage student lockers, lock codes, locker labels and welcome letters. One data file per
school in a shared folder, no server, no accounts, no internet except for updates.

- Owner: Dave Armstrong (dave@dandsarmstrong.com), Principal, Wangaratta High School.
- Repository: https://github.com/mrdavearms/locker-manager (public, MIT).
- App name: Locker Manager. Product name and app ID live in `electron-builder.yml`,
  `package.json` and `src/shared/brand.ts`.
- Australian English everywhere: UI, docs, comments, commit messages.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` |
| Run the app in development | `npm run dev` |
| Lint and format check | `npm run lint` and `npm run format:check` |
| Type-check | `npm run typecheck` |
| Unit tests (Vitest) | `npm test` |
| All four checks in one go (lint, format, type-check, unit tests) | `npm run check` |
| End-to-end tests (Playwright for Electron) | `npm run test:e2e` |
| Build renderer, main and preload | `npm run build` |
| Package installers locally (unsigned) | `npm run dist:mac`, `npm run dist:win` (x64 only; releases build x64 and arm64 in one installer), or `npm run dist:dir` (unpacked app only, fastest) |
| Check the repo for student data or secrets | `npm run check:no-student-data` (also runs on every commit) |
| Check a GitHub Release has every updater file | `npm run verify:release-assets -- v0.0.2` |
| Prove a Mac build updates itself twice in a row (N to N+1 to N+2, local web server) | `npm run proof:mac` (`scripts/release.sh` runs it before pushing) |
| Prove a change works in the built app (build, matching e2e specs, self-test, screenshots) | the `verify` skill, `.claude/skills/verify/SKILL.md` |
| Release | bump `version` in `package.json` and `package-lock.json`, commit, then `git tag vX.Y.Z && git push origin vX.Y.Z` |

## Folder layout

The target layout is SPEC.md section 8.3. Short version:

```
src/main/       Electron main process: db/, file/, import/, allocate/, codes/, render/, update/, ipc/
src/preload/    typed window.api bridge, written by hand to match the shared IPC contract
src/renderer/   React UI only
src/shared/     types, Zod schemas, IPC contract, brand.ts, terminology
resources/      build/ (icons) and fonts/ (the demo school generator is src/main/demo/)
tests/          unit/ (Vitest), e2e/ (Playwright), electron/, crash/, renderer/,
                fixtures/ (SYNTHETIC only), golden/
docs/           user-guide.md, it-guide.md, signing.md, release-checklist.md, history.md, audits/
.github/        workflows/ci.yml, workflows/release.yml
```

Development run: `npm run dev` starts Vite with hot reload and opens the app; the updater
is disabled in a development build and says so. End-to-end tests drive the BUILT app, so
`npm run build` must come before `npm run test:e2e`.

## Conventions

- TypeScript strict. No `any`. Zod validates every IPC payload in the main process.
- Pure core (`allocate/`, `codes/`, name case, group mapping, import validation and
  diffing) has no Electron imports and carries the most tests, including property tests
  with fast-check.
- Conventional commits: `feat(scope): ...`, `fix(scope): ...`, `ci: ...`, `docs: ...`.
  Release notes are generated from commit subjects, so write them for school staff.
- Never commit real student data. Only synthetic fixtures, inside `tests/fixtures/` or
  `resources/demo/`, each carrying a `SYNTHETIC` marker. A pre-commit hook enforces this
  (`scripts/check-no-student-data.mjs`). `.gitignore` already refuses `*.lockers`, `*.csv`, `*.xlsx` elsewhere.
- Never commit secrets. Signing secrets are GitHub Actions secrets only (docs/signing.md).

## Branches and releases

- `main` is the only long-lived branch. Work on short feature branches when a change is
  more than a day's work; otherwise commit straight to `main` in small steps.
  This overrides the global "work on `test`" rule: this repo has no server environment to
  test against, CI runs on every push, and releases happen only on tags.
- Releases are tag-driven (`v*.*.*`). CI must be green before tagging.
- **No pre-releases** (Dave, 17 Oct 2026). Every release, 0.x included, is a full public
  release marked latest, so fixes reach schools straight away. Each one ends with proof
  that the previous release updates itself to it (update-proof.yml).
- The app takes only full releases, unless the operator chooses the beta channel (see
  Decisions).
- **README.md and site/index.html always describe the current version** (Dave, 17 Oct 2026):
  version, status and what the app does. `scripts/release.sh` writes the version into
  `**Version X.Y.Z` and `<strong>Version X.Y.Z</strong>`; update feature wording with the
  change that adds the feature, without asking.

## Stop and ask Dave first

Schools install this app and it updates itself, so these changes are hard to undo once
they ship. Ask Dave before making any of them, even when the task seems to call for it:

- Tagging, releasing or rolling out: `git tag v*`, `scripts/release.sh`, `rollout.yml`.
  Every tag goes straight to schools as a full release (decision 5).
- The updater (`src/main/update/`) or the release and proof workflows (`release.yml`,
  `update-proof.yml`). A broken updater strands every school on the old version, as
  0.11.0 to 0.11.3 did (decisions 10, 25, 28).
- A new migration or any change to the data file format, `file_id`, backups or the edit
  lock. Older copies read the same file in the shared folder (decisions 11, 18, 21).
- Registration: the production public key, the key format, a `registration-service`
  deploy, or anything that emails a key (decision 31).
- Signing settings, signing secrets or `REQUIRE_SIGNING` (decisions 6, 28, 30).
- The `managed.json` or `registration.key` formats IT departments rely on.
- Anything that weakens code privacy: the reveal log, edit-mode-only printing, the PIN,
  or masked previews (decisions 15, 16, 17, 22).
- Anything that would make the small-school path harder (decision 23).

## High-risk files

A mistake in one of these is a security, privacy or data-loss problem. A task that changes one
is never handed to Sonnet, and the branch gets `/security-review` (Dave's `sonnet-build` rule).

- Updates and releases: `src/main/update/**`, `.github/workflows/release.yml`,
  `update-proof.yml`, `rollout.yml`, `scripts/release.sh`, `scripts/update-proof/**`,
  `electron-builder.yml`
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

## Decisions still in force

Each line says what the rule is and why. The full wording, and the decisions that are
now only history, are in docs/history.md under the same numbers.

1. Code lives in this folder; Dave's own copy of SPEC.md stays in ~/Documents/LockerManager.
2. **No named WHS preset.** The defaults reproduce the WHS set-up (228 lockers 114/114,
   Homeroom, section 4.6 code rules, Avery L7163) but are labelled defaults, never "WHS".
3. MIT licence. 4. Public repository, so the updater needs no token and CI minutes are free.
5. **No pre-releases** (see Branches and releases). Only a beta-suffixed version
   (`1.3.0-beta.2`) is a GitHub pre-release; `policy.allowPrerelease` is on only for a
   running beta or the beta channel.
6. Windows signing will use Azure Artifact Signing, which validates an organisation and
   is available in Australia (docs/signing.md).
7. **Main process and preload build as CommonJS** despite `"type": "module"`, because
   electron-updater and electron-log fail from an ES-module main and a sandboxed preload
   must be CommonJS. Channel names live dependency-free in `src/shared/channels.ts`.
8. One multi-arch Windows installer and one universal Mac DMG and ZIP. Their names are fixed
   in electron-builder.yml because the release checker and the notes template rely on them.
9. Playwright launches the project folder (`args: ['.']`) so `app.getVersion()` is ours.
10. Every release runs the automatic update proof on GitHub's Windows and Mac machines.
11. **Never edit a migration that has shipped in a release**; add a new numbered one
    (see also the `repairSchemaObjects` gotcha).
12. **If a backup cannot be written, the save still goes ahead** with a warning: refusing
    would leave the only copy of the changes in memory.
13. **sql.js traps** (verified 6 Oct 2026, sql.js 1.14.2, SQLite 3.49.1): `db.export()`
    switches `foreign_keys` OFF and invalidates every prepared statement. `src/main/db/db.ts`
    re-applies the pragmas after each export; never keep a prepared statement across a save.
    JSON functions are available. `initSqlJs()` with no options finds its own WASM file,
    including inside the packaged app's asar, so sql.js must stay in `dependencies`.
14. **Letters are built from sections, not free rich text**, so every letter stays one
    page. Words use a tiny format: blank line, `- `, `1. `, `**bold**`, `{merge_field}`.
15. **Anything with codes prints or exports only in edit mode** (Dave, 7 Oct 2026). Every
    code that leaves the app is written to `code_reveal_log`, which needs a write. The rule
    is stated next to every print button that can carry codes, in the user guide and in
    the IT guide. The screen never shows codes in previews; they are masked.
16. **PIN, not passphrase, for 1.0.** A lost passphrase would lose every code. The PIN
    (scrypt hash in setting `privacy`) unlocks for 10 minutes in main-process memory.
17. **Every code returned to the screen is logged as a reveal** (`shownCode` in privacy.ts).
18. **Edit-lock timings are fixed** (60 seconds, 10 minutes), not a setting: two computers
    with different timings could each think the other had stopped. Backup rules are a setting.
19. Staged rollout is the manual `rollout.yml` workflow; releases otherwise go out at 100%.
20. First-time tour and getting-started list (`onboarding/Tour.tsx`, `setup.status`). The
    Guide opens at the current screen's section (`src/shared/guideLinks.ts`, unit-tested).
    e2e `launchApp` marks the tour seen unless `tour: true`.
21. An allocation line may carry its own `order`; an older app drops it on save (accepted).
22. **Codes stay locked on a read-only computer** (Dave, 7 Oct 2026). Every code shown is
    written to `code_reveal_log`, and only the editing computer can write to the file, so a
    read-only computer cannot show, print or export codes. Every screen says who is editing
    and why; conflict and newer-version cases have their own wording.
23. **Small schools are first class** (Dave, 7 Oct 2026). A school that only records who has
    which locker (no import, no codes, no labels or letters) must not be blocked or nagged.
    Set-up has a quick start (`lockers.quickStart`, `QuickStartLockers.tsx`) that makes one
    area, one bank and the lockers in one step, and saves the chosen lock kind as the usual
    lock (`locks.defaults`). Home's getting-started list lets labels and letters be marked
    "We don't use this" (setting `setup.notUsed`). `tests/e2e/small-school.spec.ts` runs the
    whole simple path; any change that breaks it needs a reason.
24. **Student ID stays required**, even when added by hand: it is how a later import matches.
25. **Unsigned Macs install their own updates; updates found at start-up install at once**
    (Dave, 9 Oct 2026). Squirrel.Mac refuses every ad-hoc build, so on an unsigned Mac
    electron-updater only checks (`autoDownload` off) and `src/main/update/macInstaller.ts`
    downloads the universal ZIP with `net.fetch`, checks its SHA-512 against latest-mac.yml,
    unpacks it with `ditto`, checks bundle id, version and `codesign --verify`, and writes
    `pending-update/install.sh` (`macInstallScript.ts`). After the app quits, the script swaps
    the bundle with two renames and puts the old one back on any failure; the outcome goes to
    `update-result.json` in userData, and a failed version is offered as a download, not
    retried. `policy.macBlocker` sends the app to download-page mode when it runs from the
    DMG, a translocated copy, or a folder the account cannot write. Checks start 3 seconds
    after launch (SPEC.md 9.3 said 30); an update found before any file is opened downloads
    and restarts into the new version (`installAtStartup`), with Skip for now. `npm run
    proof:mac` proves two self-updates in a row on a real Mac before every release
    (decision 28); other Macs' App Management settings may still block the swap.
    Mac copies of 0.10.0 or older still need one manual install.
26. Every copy shows "Version X · commit · built date" (`src/main/buildInfo.ts`).
27. **Print audit.** Bump `LOGO_FACTS_VERSION` whenever the one-colour logo maker
    (`src/shared/logo.ts`) changes, so Home offers a remake. Band and heading colours come
    from `src/shared/colour.ts`.
28. **Stability audit.** Closing, quitting and updating save first and ask (`saveWaitMs`,
    20 seconds). Start-up failures show the recovery page and still start the updater.
    `--self-test` and the onward update proof run on every release build; `npm run
    proof:mac` proves two real self-updates in a row. `REQUIRE_SIGNING` stops an unsigned
    release once signing exists.
29. **Render and window limits.** Hidden render windows wait through `settleWithin`
    (`RENDER_LIMIT_MS`, 5 minutes; no limit while the system print dialog is open). A hung
    window asks Wait or Reload (`hangWatch.ts`). A whole allocation issues codes inside
    `inCodeBatch` (see Gotchas).
30. **Security audit.** School colours that are not #RRGGBB are ignored when read, so an
    edited file cannot put markup into letters. Imports cap rows and columns (`MAX_ROWS`,
    `MAX_COLS`). Restore and undo copy history, reveal and print lines forward
    (`carryForward.ts`). Backups unzip to at most 512 MB. An installed copy ignores
    `ELECTRON_RENDERER_URL`. Still open, needing Dave: publisher-checked updates and
    signing secrets reaching the ungated build job.
31. **Registration** (Dave, 25 Oct 2026; docs/superpowers/specs/2026-10-24-registration-design.md).
    From 0.13.0 a school registers once, free. No grace period: a copy with no key opens the
    school's file read-only with reason `unregistered` (no edit lock); demo and updates always
    work. Dave approves each registration by hand; keys are signed (Ed25519) and emailed from
    dave@dandsarmstrong.com; the form asks for the state. The key lives in meta
    `registration_v1` and in preferences.json, or in IT's `registration.key` beside
    managed.json. The app never sends anything to check a key. The test overrides
    `LOCKER_MANAGER_REGISTRATION=enforce` and `LOCKER_MANAGER_REG_TEST_PUBKEY` are ignored in
    an installed copy, and `--self-test` fails a packaged build with no production public key.
32. **Imports are read in a worker thread** (`parseInWorker.ts`, 1,024 MB and 2 minutes)
    because a tiny crafted spreadsheet could build millions of cells and close the app.
    The whole-file rebuild (`portable/workbook.ts`) still reads in the main process.
    "Open a backup…" carries history and the PIN forward only from the same `file_id`.

## Release lessons from Dave's other desktop apps

All are now enforced by `.github/workflows/release.yml` and
`.github/release-notes-template.md`; the reasons are in docs/history.md. Don't remove the
`verify-version` or `create-draft` jobs, `mac.identity "-"`, or the first-launch steps in the
notes template without reading them first.

## Known, accepted

- `npm audit` reports sprintf-js (moderate, denial of service) through electron-builder's
  own dependencies. It runs only on the build machine and is not inside the shipped app.
  No fixed electron-builder exists as of 6 Oct 2026; re-check after each electron-builder bump.
- `npm audit --omit=dev` reports uuid below 11.1.1 (moderate) through exceljs. The flaw is
  in uuid's v3, v5 and v6 when a buffer is passed; exceljs only calls `v4()` with no buffer,
  so it cannot be reached. The only "fix" offered is exceljs 3.4.0, years older. Re-check
  after each exceljs bump (18 Oct 2026).
- Dependabot flags glob 7.2.3 (moderate, absolute `ignore` pattern bypassed when the folder
  name has braces) through exceljs's archiver and unzipper. exceljs only appends entries
  to a zip and reads one with `unzip.Parse`; it never calls glob, and neither does our code.
  The fix is glob 14, which exceljs cannot take. Re-check after each exceljs bump (8 Dec 2026).
- `npm audit --omit=dev` reports unzipper 0.10.14 (high, GHSA-2756-j7rr-9464, Zip Slip: a
  crafted zip writes files outside the folder it is unpacked into) through exceljs 4.4.0.
  The flaw is in unzipper's extract-to-folder code. Our three exceljs uses (`import/parse.ts`,
  `portable/workbook.ts`, `reports/export.ts`) call `wb.xlsx.load` and `writeBuffer`, which
  use JSZip in memory and never touch unzipper. Only exceljs's streaming reader uses
  unzipper, with `unzip.Parse` into temporary files it names itself; we never use it. The
  only "fix" offered is exceljs 1.7.0, years older. GitHub raised and then withdrew alert 83
  on 12 Dec 2026, then raised it again as alert 84 on 13 Dec; the reasoning is unchanged.
  Re-check after each exceljs bump (12 Dec 2026).
- Opened after the 8 Dec triage, seen 26 Dec 2026: alerts 84 (unzipper, above), 85 and 86
  (vite, development only) and 88 (papaparse, reachable through pasted tables). See
  docs/superpowers/plans/2026-12-26-excellence/ for what was done about each.
- Build-machine only, through electron-builder, eslint or electron's own installer, never
  inside the shipped app: tar below 8.0.2 (high, harmful archives), cross-spawn below 7.1.1
  (Windows command injection), minimatch below 11.0.8, undici below 6.29.1 and 7.30.1, and
  fast-uri below 3.1.9. They handle only our own files and npm and GitHub downloads. tar
  and minimatch need major versions those tools do not accept yet; cross-spawn, undici and
  fast-uri have in-range patch fixes for the next routine update. Re-check after each
  electron-builder or electron bump (8 Dec 2026).
- **All 58 remaining Dependabot alerts were dismissed on GitHub on 8 Dec 2026**, each with a
  comment. The full record, alert numbers and when to look again are in
  docs/audits/2026-12-08-dependabot-triage.md. Read it before acting on an alert.
- registration-service: glob 10.5.0 and minimatch 9.0.9 come with firebase-admin's
  optional Google Cloud libraries (rimraf) and are never called with any input from a
  registration. The fixes are major versions firebase-admin does not accept (8 Dec 2026).
- registration-service: nodemailer 8.0.11 has 15 alerts (fixed in 10.1.4, two major
  versions on). Every address is checked by Zod's strict `.email()` (no quotes, comments,
  angle brackets or semicolons, at most 200 characters) before nodemailer sees it, the
  service sends only to Gmail over TLS, and it never uses `raw`, DKIM, file or URL content.
  None of the flaws can be reached. Upgrade to nodemailer 10 as its own change, with a
  real test email, not as an alert fix (8 Dec 2026).
- The renderer bundle is about 765 kB, minified (`build.minify` in electron.vite.config.ts;
  electron-vite stopped minifying by default and it reached 1.7 MB before 24 Oct 2026).
  Loaded from disk inside Electron this is instant; look at it only if start-up ever feels slow.

## Where things live

- `src/main/db/`: sql.js wrapper (`db.ts`), migrations (`migrations/NNN_*.sql`, imported
  with `?raw`), audit and meta helpers (`context.ts`), new file (`newFile.ts`), summaries
  and history differences (`summary.ts`).
- `src/main/file/`: all of SPEC.md section 6, Electron-free. `session.ts` owns the open file
  (open, debounced save, heartbeat, read-only polling, conflicts, copies, backups, restore);
  `atomicSave.ts`, `lockFile.ts`, `backups.ts`, `siblings.ts`, `readDataFile.ts` are the
  pieces. Every file-system call goes through `FsPort` so tests inject faults.
- `src/main/fileService.ts`: the only Electron glue for the data file (dialogs, IPC, demo).
- `src/main/prefs/preferences.ts`: per-computer settings (operator, recent files).
- `src/main/demo/demoSchool.ts`: the synthetic WHS-shaped school, deterministic by seed. It
  is also the fixture for the M4 golden allocation test.
- `tests/unit/file/faultyFs.ts`: fault injection; `tests/crash/`: the real kill-during-save
  test (bundles a child with esbuild); `tests/e2e/launch.ts`: launches the built app with
  its own `--user-data-dir`, which also gives each copy its own single-instance lock, and
  answers native dialogs through `app.evaluate`.
- `tests/fixtures/schema/vN-SYNTHETIC.lockers`: one file per released schema version. The
  fixture test writes the newest one if missing; commit it with any new migration.

- `src/main/registration/`: `keyFormat` (parse and verify a key), `policy` (what each state
  allows), `fileKey` (the key in the data file), `registration`, `afterOpen`, `send`, `ipc`.
  `registration-service/` is the Firebase functions project; `npm run registration:sync-key-format`
  keeps its copied files in step (CI checks). `scripts/registration-make-key.mjs`
  (`npm run registration:make-key`) makes a key by hand. The website form is `site/register/`.

## Data requests (since M2)

Data reads and writes from the window go through the `rpc` channel. About 63 other channels
(`src/shared/channels.ts`, most registered in `src/main/fileService.ts`) cover the file
itself: open, save, undo, restore, backups, printing and updates.
- `src/shared/rpc.ts`: every method with its Zod input schema (`rpcParams`) and result type
  (`RpcResults`). Adding a feature = add the method here first.
- `src/main/rpc/handlers.ts` and the five `*Handlers.ts` files beside it (students, lockers,
  labels, letters, rollover): one entry per method: `read` (runs on the open file),
  `write` (runs inside `session.write`: read-only and conflict checks, transaction, history
  entry from `audit(params, result)`, debounced save) or `pure` (no file needed). TypeScript
  refuses to build if a method has no handler.
- Renderer: `useRpc(method, params)` fetches and refetches when the file's `revision`
  changes; `call(method, params)` throws a plain message; `useAction()` shows it.
- Repositories in `src/main/repos/*.ts` are plain functions on `LockerDb`, unit-tested
  without Electron. They take an `OperatorContext` for timestamps.
- The window's words come from `useTerms()` (terminology); never hard-code "Homeroom",
  "Locker" and so on in UI text.

## Gotchas

- e2e tests run with registration off unless `launchApp({ registration: 'enforce' })`. The
  e2e fixture is a demo file (meta `demo=1`), which never needs a key, so registration tests
  set demo to `'0'` (see `placeSchoolFile` in tests/e2e/registration.spec.ts).
- `npm run registration:make-key` calls the real `gcloud`, which hits the dave@ re-sign-in
  problem (global CLAUDE.md). Run it with the ADC token: put
  `command gcloud auth application-default print-access-token` in a temp file and set
  `CLOUDSDK_AUTH_ACCESS_TOKEN_FILE` to it and `GOOGLE_CLOUD_QUOTA_PROJECT=locker-manager-reg`.
  Worked 25 Oct 2026 (R-00003, a test key).

- **Electron's fs treats a `.asar` file as a folder.** A recursive `rm` of a folder holding a
  downloaded app fails with ENOTEMPTY. 0.11.0 to 0.11.3 hit this on `pending-update`, so
  every Mac stopped updating after one self-update and needed a manual install (fixed in
  0.11.4). Deletes in `src/main` go through `removeTree` (`original-fs`); an ESLint rule
  refuses plain `rm`. Two more guards: a leftover download that will not delete never stops
  an update (`freshStagingDir`), and the Mac update proof starts from a copy that has
  already updated itself once (from 0.11.4 on). The rule behind all three: nothing an
  update leaves on disk may stop the next update.
- Vitest runs on plain Node, which has no asar patch, so update folder code is also tested in a
  real Electron main process (`npm run test:electron`, tests/electron/). Only a real asar archive
  shows the fault (a text file named .asar deletes fine), and only async `rm` fails, not `rmSync`.

- A copy started with `--user-data-dir` logs into that folder (`resolvePathFn` in
  index.ts): electron-log ignores `app.setAppLogsPath`. The Mac install script passes that
  flag on when it reopens the app. In `macInstallScript.ts`, bash's `${...}` must be
  written `\${...}` because the script is a JavaScript template string.

- End-to-end test windows open in the background (`LOCKER_MANAGER_BACKGROUND=1`, set in
  `tests/e2e/launch.ts`) so they do not take focus while you work.

- A test that passes the PID of its own child to a "wait until this process ends" check
  waits forever: the child stays a zombie (still answers `kill -0`) until the parent reaps
  it, and a synchronous call never lets Node reap it. Start the dummy through
  `bash -c 'sleep 1 & echo $!'` so the system reaps it (tests/unit/update/).
- `tests/e2e/onboarding.spec.ts` polls preferences.json: slow Windows runners read it before
  the app had written it, which failed CI on the simple-schools merge.

- React's `react-hooks/set-state-in-effect` lint rule forbids resetting form state in an
  effect when a dialog opens. Put the form in a child component inside the Radix dialog
  content instead; it mounts fresh each time the dialog opens.
- In dark mode `--color-brand` lightens for contrast, so large panels use `--color-panel`
  (deep teal in both modes). Use `bg-panel text-on-panel` for hero bands.
- A save whose final `stat` fails after a successful rename must still count as saved; the
  property test found this.
- `--user-data-dir` is honoured by Electron for `app.getPath('userData')`; no test hook needed.
- Prettier reflows long lines, so scripted find-and-replace edits against source often miss.
  Use the Edit tool on freshly read text.
- Windows reports an installed app's version with four parts (0.1.0.0).
- Windows CI runners are slow at file operations: the atomic-save property test took over
  5 seconds there, so `vitest.config.ts` gives tests 30 seconds on CI. v0.3.0 was never
  tagged because of this; M3 shipped inside v0.4.0.
- Chromium's printToPDF sets page sizes in steps of about 0.24 pt: with `preferCSSPageSize` an
  A4 page is 594.96 x 841.92 pt (0.11 mm narrow); giving `pageSize` in inches is worse
  (0.23 mm wide). Content is laid out from the top-left in exact CSS mm, so label positions
  are unaffected; the labels e2e test allows 0.15 mm on page size and checks text positions.
- `scripts/release.sh` stops if CI fails. Do not pipe it through `tail` in the background:
  the pipe hides its exit status.
- The Mac proof (`npm run proof:mac`) serves its update feed on port 8765. Dave's Redaction
  Tool backend also listens on 8765; run `ONWARD_PORT=8799 scripts/release.sh X.Y.Z` while it
  is open. The proof now stops at once and names the program holding the port (8 Dec 2026).
- A push made while GitHub Actions is down may never start CI, and release.sh then stops
  before tagging. Push a new small commit once Actions is back (githubstatus.com).
- Node's `TextDecoder('windows-1252')` is really Latin-1: it turns Excel's curly apostrophe
  (0x92) into a control character. `src/main/import/decode.ts` maps 0x80 to 0x9F by hand.
- Year levels are stored as plain text numbers ("7"), never "Year 7"; screens add the
  terminology word. Groups are stored as the export code ("07A"); `groups.displayMap`
  (setting) gives the display ("7A").
- Import presets live in `src/shared/importPresets.ts` so the window can re-match columns
  instantly when the operator picks another header row.
- `repairSchemaObjects` compares each trigger's SQL text exactly with what the shipped
  migrations make. Never edit a shipped migration (it was already a rule); a trigger added or
  changed in place, outside a new migration, would be removed from every school's file on open.
  `tests/unit/db/schemaGuard.test.ts` checks every schema fixture comes through untouched.
- Inside `inCodeBatch` (src/main/repos/codes.ts), the codes in use are read once and then
  kept up to date only by `writeCode`. Anything else that changes a lock's code, a lock's
  status or a code set entry inside a batch makes the copy wrong and can let a duplicate
  code through. Change codes only through `writeCode` there; tests/unit/codeBatch.test.ts
  checks the batch gives the same codes as one lock at a time.
- `codeKey(db)` CREATES the key if the file has none. Inside `session.read` use
  `readCodeKey(db)` instead, or a read silently changes the file.
- Letters are measured in a hidden window with JavaScript on (`overflowingLetters` in
  `src/main/render/pdf.ts`); the page itself carries a CSP that forbids scripts. Labels and
  PDFs are rendered with JavaScript off.
- Never pipe `curl` into `grep -q` in a workflow: grep stops early, curl reports a write
  failure, and pipefail fails the step even though the text was found.
- Every download from a GitHub Release counts in its public download total, which
  repo-stats reports as installs. The update proof takes the previous installer from the
  Release run's artifacts (kept 90 days, SHA-256 checked against the asset's digest;
  `scripts/update-proof/fetch-previous.sh`) and falls back to the public release, with a
  notice, only if they have expired. Don't add CI steps that download release installers.

## Current status

v0.13.4 is out. The work in docs/superpowers/plans/2026-12-26-excellence/ (file safety,
privacy and import fixes, accessibility, screen design, leavers, fixed-code padlocks,
Replace this lock) is on `excellence/integration` and is not released; its progress.md
says what is checked and what is still to do.

Milestones M1 to M8, the review fixes and the simple-schools work are built; their history
is in docs/history.md. 1.0 waits for Dave's hand checks: a real label sheet on a laser
printer, letters on paper, a Windows PC install, and signing once bought.

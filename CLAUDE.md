# CLAUDE.md: Locker Manager

Working notes for Claude Code. Keep this short and current. Read SPEC.md before any
non-trivial change; it is the full product and technical specification, and section 15
("Lessons from the real WHS deployment") is a list of hard requirements, not background.

_Last updated: 29 October 2026 (review fixes, decision 32; registration for 0.13.0, decision 31; 1.0 waits for Dave's hand checks)._

## What this is

Locker Manager is a free, open-source desktop app (Windows and macOS) that schools use to
manage student lockers, lock codes, locker labels and welcome letters. One data file per
school in a shared folder, no server, no accounts, no internet except for updates.

- Owner: Dave Armstrong (dave@dandsarmstrong.com), Principal, Wangaratta High School.
- Repository: https://github.com/mrdavearms/locker-manager (public, MIT).
- App name: Locker Manager. Product name and app ID live in `electron-builder.yml`,
  `package.json` and `src/shared/brand.ts` once M0 lands.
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
| Release | bump `version` in `package.json` and `package-lock.json`, commit, then `git tag vX.Y.Z && git push origin vX.Y.Z` |

## Folder layout

The target layout is SPEC.md section 8.3. Short version:

```
src/main/       Electron main process: db/, file/, import/, allocate/, codes/, render/, update/, ipc/
src/preload/    typed window.api bridge, generated from the shared IPC contract
src/renderer/   React UI only
src/shared/     types, Zod schemas, IPC contract, brand.ts, terminology
resources/      icons, fonts, sample logo, demo data generator
tests/          unit/ (Vitest), e2e/ (Playwright), fixtures/ (SYNTHETIC only), golden/
docs/           user-guide.md, it-guide.md, signing.md, release-checklist.md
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
  (M0). `.gitignore` already refuses `*.lockers`, `*.csv`, `*.xlsx` elsewhere.
- Never commit secrets. Signing secrets are GitHub Actions secrets only (docs/signing.md).
- Minimum footprint: touch only what the task needs. Mention nearby problems, don't fix them.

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

## Decisions made so far (and why)

1. **Repository root is `/Users/davidarmstrong/Antigravity/LockerManager`**, not
   `~/Documents/LockerManager` as the kick-off prompt said. The global rule is that all
   code lives under `Antigravity/`; the Documents folder holds only Dave's copy of
   SPEC.md and START-PROMPT.md. SPEC.md was copied here unchanged.
2. **No named WHS preset** (Dave, 6 Oct 2026). The defaults still reproduce the WHS
   working set-up (SPEC.md principle 6): 228 lockers split 114/114, Homeroom terminology,
   the code rules in section 4.6, Avery L7163 at the measured 14.0 mm top and 38.0 mm
   height. They are labelled as defaults, never as "WHS".
3. **MIT licence** (Dave, 6 Oct 2026). LICENSE is at the root.
4. **Public repository.** Needed so the updater needs no token and Mac and Windows CI
   minutes are free.
5. **No pre-releases; auto-update takes full releases** (changed by Dave, 17 Oct 2026).
   release.yml publishes every version as a full release marked latest; only a version
   with a beta suffix (`1.3.0-beta.2`) is a GitHub pre-release. electron-updater ignores
   pre-releases unless `allowPrerelease` is on, which `policy.allowPrerelease` sets only for
   a running beta or the beta channel. v0.0.x to v0.11.1 were published as pre-releases;
   v0.11.2 was changed to a full release. Installed copies up to 0.11.2 still accept
   pre-releases, so they take full releases too.
6. **Windows code signing**: Azure Artifact Signing (the new name for Azure Trusted
   Signing) lists Australia as a supported country for organisation validation as of
   October 2026. Earlier notes in the redaction tool repo saying it was unavailable here
   are out of date. Validation is of an organisation, not a person (docs/signing.md).
7. **Main process and preload are CommonJS** (`out/main/index.cjs`, `out/preload/index.cjs`)
   even though package.json says `"type": "module"`. electron-updater and electron-log are
   CommonJS packages whose named exports fail from an ES-module main process, and a
   sandboxed preload must be CommonJS with no runtime imports. `src/shared/channels.ts`
   holds the IPC channel names with no dependencies for that reason; `src/shared/ipc.ts`
   adds the Zod schemas and is imported by main and (types only) by the renderer.
8. **One Windows installer for x64 and arm64** (electron-builder's multi-arch NSIS), named
   `Locker-Manager-Setup-<version>.exe`; one universal Mac DMG and ZIP named
   `Locker-Manager-<version>-universal.<ext>`. Names are set explicitly in
   electron-builder.yml so the release checker and the notes template can rely on them.
9. **Playwright launches the project folder** (`electron.launch({ args: ['.'] })`), not the
   built file, so Electron reads package.json and `app.getVersion()` is ours.

10. **M1 scope decisions** (Dave, 6 Oct 2026). The conflict screen in M1 lets the operator
    keep one whole version (the other is always kept as a dated backup); change-by-change
    merging arrives in M4. Every release runs an automatic update proof on GitHub's
    Windows and Mac machines (`.github/workflows/update-proof.yml`, job `prove`).
11. **Migration 001 is the whole SPEC.md section 3 data model**, so the migration machinery
    is exercised from the first release. Later milestones add numbered migrations; never
    edit a migration that has shipped in a release.
12. **If a backup cannot be written, the save still goes ahead** and the operator sees a
    warning. Refusing to save would leave the only copy of their changes in memory, which
    is the bigger risk; the original file is untouched until the final rename either way.
13. **sql.js traps** (verified 6 Oct 2026, sql.js 1.14.2, SQLite 3.49.1): `db.export()`
    switches `foreign_keys` OFF and invalidates every prepared statement. `src/main/db/db.ts`
    re-applies the pragmas after each export; never keep a prepared statement across a save.
    JSON functions are available. `initSqlJs()` with no options finds its own WASM file,
    including inside the packaged app's asar, so sql.js must stay in `dependencies`.
14. **Letters are built from sections, not free rich text** (explained to Dave 6 Oct 2026,
    and shown to staff at the top of Settings, Letters). A template is an ordered list of
    blocks (heading band, stripe, student panel, words, picture, space), each shown for all
    locks or one kind, with words per language. This keeps every letter to one page and
    makes the WHS layout the default. Words use a tiny format: blank line, `- `, `1. `,
    `**bold**`, `{merge_field}`.
15. **Anything with codes prints or exports only in edit mode** (Dave, 7 Oct 2026). Every
    code that leaves the app is written to `code_reveal_log`, which needs a write. The rule
    is stated next to every print button that can carry codes, in the user guide and in
    the IT guide. The screen never shows codes in previews; they are masked.
16. **PIN, not passphrase, for 1.0** (SPEC.md 17 item 5). An optional PIN (scrypt hash in
    setting `privacy`) gates showing, printing and exporting codes; unlock lasts 10 minutes in
    main-process memory and resets when another file opens. A passphrase that wraps the code
    key is left for later: losing it loses every code, which is the bigger risk for schools.
17. **Codes returned by assign, move and new code are logged as reveals** (`shownCode` in
    `src/main/privacy.ts`). Before M8 they reached the screen without a reveal log entry.
18. **Edit-lock timings are fixed, not a setting** (7 Oct 2026). SPEC.md 7 item 13 lists the
    heartbeat interval and stale-lock time as settings. They stay fixed (60 seconds and 10
    minutes) and Settings, Storage shows them with the reason: two computers with different
    timings could each think the other had stopped. Backup rules are a setting
    (`storage.backupRules`, read by `backupPolicyFor` at every backup).
19. **Staged rollout is a manual workflow** (`.github/workflows/rollout.yml`): it sets
    `stagingPercentage` in a release's latest.yml and latest-mac.yml. Releases go out at 100%
    unless someone runs it; the update proof runs before any share is set.
20. **First-time help** (Dave, 7 Oct 2026). A six-card welcome tour (`src/renderer/src/onboarding/Tour.tsx`)
    shows once per computer, the first time any school file is open (not over the set-up
    steps or a conflict); `tourSeenAt` in preferences.json. Taken again from the Guide or
    the Help menu. Home shows a getting-started list (set-up, import, allocate, labels,
    letters) ticked from real data (`setup.status`); Hide is per computer and per file
    (`checklistHidden`). The set-up steps gained Codes (rules only), Labels and letters, and
    Your file, and reopen from the Guide. The Guide opens at the section for the current
    screen (`src/shared/guideLinks.ts`; a unit test checks every slug exists, and that
    Getting started stays the first section). e2e `launchApp` marks the tour seen unless
    `tour: true`.
21. **Each allocation line can have its own order** (Dave, 7 Oct 2026). Optional `order` on
    an `AllocationRule` (student order, locker order, gap after group, gap after bank);
    `planForRule` combines it with the plan's usual order, in the engine and in
    `suggestLocker`. Accessible-first and groups placed last stay school-wide. No migration:
    a plan without `order` reads as before, and the golden snapshot is unchanged. An older
    app that saves the plan drops the lines' own orders (Zod strips unknown keys); accepted.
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
24. **Student ID stays required** (Dave, 7 Oct 2026), even for students added by hand. It is
    how a hand-added student is matched on a later import.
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
    and restarts into the new version (`installAtStartup`), with Skip for now. Not yet proven
    on a real Mac: macOS 13+ App Management may block the swap. The first proof is the update
    proof for 0.11.1 (scripts/update-proof/mac.sh looks for `mac-self-install=yes` in the log).
    Mac copies of 0.10.0 or older still need one manual install.
26. **Every copy shows its build** (Dave, 9 Oct 2026). electron.vite.config.ts stamps the
    short commit (`GITHUB_SHA`, else `git rev-parse`) and build time into the main process
    (`src/main/buildInfo.ts`, `AppInfo.commit` and `builtAt`). The line "Version X · commit ·
    built date" shows on Home, in the bottom bar (wide windows), under Welcome, and in About.

27. **Print audit fixes** (Dave, 15 Oct 2026; docs/audits/2026-10-15-print-output-audit.md).
    The one-colour logo maker (`src/shared/logo.ts`) never makes see-through pixels solid,
    keeps a white card white, and adapts its cut-off for pale logos. What the app learns
    about a logo when it is chosen is kept in setting `logo.facts` (`LOGO_FACTS_VERSION`;
    bump it when the maker changes, and Home offers a remake). Colour letters choose black
    or white band words and darken the school colour for headings (`src/shared/colour.ts`);
    the logo goes on a white tile only when it would vanish (`needsLogoTile`). The logo is
    written into each page's style sheet once. Print… sends A4 or Letter by name.

28. **Stability audit fixes** (Dave, 20 Oct 2026; docs/audits/2026-10-20-stability-audit.md).
    Undo clears a reveal line's link to a student or locker the older snapshot lacks;
    migration 005 repairs files that already have one, and `migrate()` fails only on links
    a migration breaks. Start-up runs in one try/catch: a failure shows the recovery page
    and still starts the updater. Windows writes `update-attempt.json` before installing
    and offers a version whose install did not finish as a download; a copy the account
    cannot change (per-machine) is download-page only. Closing, quitting and updating save
    first and ask (Try again, Close anyway, Cancel); saves wait at most 20 seconds
    (`saveWaitMs`). Windows `session-end` runs `emergencyStop` (synchronous backup, save,
    lock release). Locks are also judged by this computer's clock (`observeLock`), and a
    lock from the same person's stopped copy on this computer is free. **Open a backup…**
    on the first screen (`restoreBackupFile.ts`). `--self-test` checks an installed copy;
    every release build runs it and the onward update proof (`scripts/update-proof/onward-*`)
    before publishing. On a Mac, `scripts/release.sh` first runs `npm run proof:mac`
    (`onward-mac.sh --two-updates`): two real self-updates in a row, each passing
    `--self-test`; GitHub keeps the one-update proof from planted leftovers. Rollout accepts 0 to withdraw a release; `REQUIRE_SIGNING` (repo
    variable) stops an unsigned release once signing exists.

29. **Efficiency and stability pass** (Dave, 24 Oct 2026; v0.12.1). Hidden render windows
    wait through `settleWithin` (`src/main/render/settle.ts`): a crashed page always fails
    the wait; PDFs and letter checks also stop after `RENDER_LIMIT_MS` (5 minutes); prints
    through the system dialog have no limit, because the dialog may still be in use. A
    window that stops answering asks Wait or Reload (`src/main/hangWatch.ts`); Reload stops
    its process so the crash handler in window.ts reloads it. Two error catchers: the whole
    window (`AppErrorBoundary`) and the screen area (`ScreenErrorBoundary`, cleared by
    choosing another screen). `useRpc` reports a failed request as `error`. A whole
    allocation issues codes inside `inCodeBatch` (see Gotchas). The Students search waits
    250 ms after typing; table rows and locker tiles are memoised. The problems panel was
    measured fine (70 ms, large-school audit) and is not cached.

30. **Security audit fixes** (24 Oct 2026; docs/audits/2026-10-24-security-audit.md). Change
    PIN shares unlock's wrong-try limit (`checkGuess` in privacy.ts). School colours that are
    not #RRGGBB are ignored when read (`getSchoolProfile`), so a file or workbook edited
    outside the app cannot put markup into letters. Imports limit rows and columns while
    parsing (`MAX_ROWS`, `MAX_COLS` in import/parse.ts; SheetJS `sheetRows` and a clamped
    range, Papa `preview`). A restore keeps the current PIN setting and copies forward every
    history, reveal and print line (`src/main/file/carryForward.ts`, shared with undo). On
    open and on every reload, `repairSchemaObjects` (src/main/db/schemaGuard.ts) drops views
    and any trigger the migrations for that schema version do not make, and puts back missing
    app triggers, before and after migrating; history line `file.schema_repaired`. Backups
    unzip to at most 512 MB. An installed copy ignores `ELECTRON_RENDERER_URL`. Still open,
    needing Dave: publisher-checked updates (signing, or an app-level update signature) and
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

32. **Review fixes, app side** (29 Oct 2026). Import files are read in a worker thread
    (`src/main/import/parseInWorker.ts`, built as `out/main/importWorker.cjs`) with a
    1,024 MB memory limit and a 2-minute time limit: a few-kilobyte crafted spreadsheet could
    make ExcelJS or SheetJS build millions of cells and close the app. `--self-test` reads a
    small table through the worker, so every release proves it loads from inside the asar.
    The whole-file rebuild (`portable/workbook.ts`) still reads in the main process.
    `repairSchemaObjects` drops views before reading triggers (a view takes its own triggers
    with it), and a failed repair on open gives back the edit lock. "Open a backup…" carries
    history and the PIN forward only from a file with the same `file_id`.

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

## Lessons carried over from Dave's other desktop apps

From `~/Antigravity/redaction tool/CLAUDE.md` and `~/Antigravity/jacks iep generator/`:

- **Create the GitHub Release once, in its own job, before the Mac and Windows builders
  run.** Two parallel `electron-builder --publish` runs each created a release for the
  same tag; the empty one won the download URLs and every installer 404'd.
- **`mac.identity: "-"` is required** for ad-hoc signing. electron-builder 26.15 no
  longer ad-hoc signs by default when no certificate is present, and an unsigned app
  reports as "damaged" on Apple silicon.
- **A version-check job must fail the release in seconds** if `package.json` does not
  match the tag. A mismatch puts installers on the wrong release and users are told they
  are up to date forever.
- **Published asset names replace spaces with dashes** (`Locker-Manager-Setup-0.0.2.exe`).
- **Release notes must carry the first-launch security-warning steps** for both
  platforms, every release, because staff reach the release page from the update prompt
  and never read the README.
- Squirrel.Mac rejects an update whose signature does not match the running app, so an
  unsigned Mac build cannot use it. Since 0.11.0 the app replaces its own bundle instead
  (decision 25); SPEC.md 9.2 still describes the older download-page behaviour.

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

All data reads and writes from the window go through ONE channel, `rpc`:
- `src/shared/rpc.ts`: every method with its Zod input schema (`rpcParams`) and result type
  (`RpcResults`). Adding a feature = add the method here first.
- `src/main/rpc/handlers.ts`: one entry per method: `read` (runs on the open file),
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

## Current milestone

**M1: data file and safety.** Built 6 Oct 2026: the `.lockers` file, migrations, atomic
save, edit lock, read-only mode, takeover, conflict and sync-copy screens (whole-version
choice), backups with preview and restore, the demo school, and the automatic update proof
in release.yml. Releasing as v0.1.0. Backups stay on every save (SPEC.md 6.5);
over the size cap, recent bursts are thinned to one per 10 minutes before older history is
touched. v0.1.0 released; update proof passed on Windows (0.0.2 installed 0.1.0 by itself)
and Mac (download page offered).

**M2: set-up and locations.** Built 6 Oct 2026: set-up wizard, school profile with logo and
automatic mono version (with the white-on-transparent warning), terminology presets,
areas, banks, bulk locker builder with preview, the Lockers screen, out of service,
reserve, accessible, shared lockers, the deliberate Renumber tool, lock kinds per bank.
v0.2.0 released; update proof passed automatically on Windows and Mac.

**M3: import.** Built 6 Oct 2026: CSV (any delimiter, BOM, UTF-16, Windows-1252), XLSX
(exceljs), XLS and ODS (SheetJS from cdn.sheetjs.com, not npm), pasted tables; header-row
detection; presets (Compass confirmed; Sentral, SIMON, Xuno, Synergetic, TASS, CASES21 best
known); name case with Mac, particle and two-word flags; group display mapping; year level
from column, group code or file; validation; comparison; apply; possible leavers limited to
the year levels imported; exclusions (ZZZ by default in new files); Students screen with
name checks and corrections that survive imports. Migration 002 adds
`student.not_in_import_since` and `student.name_check`. v0.3.0 released.

**M4: codes and allocation.** Built 6 Oct 2026. Codes: rules (src/main/codes/rules.ts),
secure or seeded generation, AES-256-GCM at rest with the key in meta `code_key_v1`
(src/main/codes/cipher.ts), code sets for next year (one per locker, never last year's) and a
spare pool, reveal logged in `code_reveal_log`. Lock code states: `reset_no_code` (on 0000) ->
issue -> `set`; holder changes -> `needs_new_code`; recode or swap -> `awaiting_physical_reset`;
"Reset done" -> `set` or `reset_no_code`. Allocation engine (src/main/allocate/engine.ts) is
pure; the golden test runs it on the demo school and its reference output is the snapshot in
tests/unit/__snapshots__/allocation.test.ts.snap (checked by eye 6 Oct 2026). Manual tools:
assign (suggests first spare in the student's area), release, move, swap. Undo and redo:
session snapshots before each write (50 steps, 200 MB cap); history lines written since a
snapshot are copied into it, so history stays append-only. History screen, Ctrl+K quick find,
Ctrl+Z undo. v0.4.0 released; update proof passed on Windows and Mac.

**M5: labels.** Built 6 Oct 2026. Stocks in src/main/render/stocks.ts (published Avery
geometry; measured values saved as overrides; custom stocks), geometry maths in
src/shared/labelGeometry.ts, Layout A designed on a 99.1 x 38 mm label and scaled
(src/main/render/layout.ts), auto-fit with fontkit measuring the bundled Arimo font
(src/main/render/fit.ts: shrink by 0.5 pt, then two lines, then report too long), sheets
as HTML in exact mm (labelSheet.ts), printed to PDF by a hidden window with JavaScript off
(pdf.ts), calibration page with 100 mm scale bar and rulers, printer nudges by name,
designer with drag, resize and 0.5 mm snap. The default stock is L7163 at the published
figures, not WHS's measured ones (no named WHS preset); the "Measure your sheet" helper
covers the low-printing problem. Golden image tests/golden/labels-L7163-sheet1.png is
checked on macOS only (fonts render differently on Windows); the e2e test checks text
positions in the PDF with pdf.js on every platform. Releasing as v0.5.0. Next: M6 letters
and reports.

**M6: letters, reports and exports.** Built 6 and 7 Oct 2026. Migration 003 adds the
`image` table (school's own pictures). Letters: `src/shared/letters.ts` (model),
`src/main/letters/` (standard template, word format), `src/main/render/letter.ts` (HTML in
mm), `src/main/repos/letters.ts` (who gets a letter, held back reasons, languages via
`student.custom.language`), `src/main/documentService.ts` (save, print, overflow check,
page count check, reveal log). Reports: `src/shared/reports.ts`, `src/main/reports/build.ts`
(eight reports), `src/main/render/report.ts` (tables, CONFIDENTIAL watermark, page-number
footer), `src/main/reports/export.ts` (CSV with BOM and formula guard, XLSX). Whole-file
export and rebuild: `src/main/portable/workbook.ts`. Screens: Letters, Reports, Settings
Letters (designer), student panel letter and language. v0.6.0 released.

**M7: year rollover and keys.** Built 7 Oct 2026. `src/main/repos/rollover.ts`: progress in
setting `rollover.progress` (so it survives closing the file and works for a second
person), self-reset record (`recordOnZero`: settable locks to `reset_no_code`, code
cleared, history closed), archive (typed `START <year>`, ends current assignments with
`year_rollover`, locks still on a known code to `needs_new_code`, old year archived, new
year active, an unused year code set made before the rollover moves to the new year),
promote (year level + 1, last year level marked left). The window keeps a named backup
first through `file:namedBackup` (`session.keepNamedBackup`). Key register:
`src/main/repos/keys.ts`, panel in the Lockers screen for keyed locks. v0.7.0 released.

**M8: polish.** Built 7 Oct 2026. In-app guide (`src/renderer/src/help/`, docs/user-guide.md
read with `src/shared/markdown.ts`, "Show me" map by section slug), problems panel
(`src/main/repos/problems.ts`), practice copy (`file:practice`, meta `practice`), PIN and
auto-hide (`src/main/privacy.ts`, `PinGate` in the window), settings file
(`src/main/portable/settingsFile.ts`), this computer's settings (`src/main/computerService.ts`:
theme through `nativeTheme`, text size through zoom factor, high contrast through
`data-contrast`, update channel and automatic install), managed settings
(`src/main/managed.ts`, `LOCKER_MANAGER_MANAGED` overrides the path for tests), start-up
recovery page (`src/main/recovery.ts`, packaged builds only), accessibility test with axe-core
in light and dark (tests/e2e/accessibility.spec.ts, reduced motion so colours are final).
The left menu becomes a top row in narrow windows and at large text sizes. Releasing as
v0.8.0. Next: 1.0 after Dave's hand checks (real label sheet on a laser printer, letters on
paper, a Windows PC install, signing when bought).

**Promised items closed after M8** (7 Oct 2026). Per-change conflict merge (Dave chose it for
M4; it was missed until now): the session keeps a journal of unsaved changes with each rpc
method and its input (`session.write(..., replay)`), and `mergeConflict` loads the other
version and replays the ticked changes through `replayChange` in `src/main/rpc/registry.ts`,
skipping any that throw. History "Put back to before this…" (`src/main/restoreRecord.ts`)
reads the student or locker from the first backup after the change that does not yet hold
its history line. Label QR links open the locker (`src/main/links.ts`). Landing page draft
in `site/index.html`, published to GitHub Pages by `.github/workflows/pages.yml`.

**Independent review fixes** (7 Oct 2026, before v0.9.0). Undo copies history rows into the
older snapshot with foreign keys off, and puts the step back if it fails. Every file with
codes is recorded first, then written (`pickOutputPath`, record, `writeOutput`). The
whole-file export records every locker with a current, past or next-year code, plus one
line for the spare pool (`lockersWithAnyCode`, `logReveal`). Letters "changed" is per
locker, from `print_job.records`. A year code set made while lockers are out is reserved
(setting `codes.reservedForNextYear`), skipped by `nextCodeFor`, and moved to the new year by
`archiveYear`. A PIN change empties the undo list. A practice copy is recorded in the real
file. Workbook import drops logo types the app does not make.

**Fix-before-1.0 (7 Oct 2026, merged).** A message strip confirms each
change for 8 seconds with Undo. Students can be added by hand (matched by student ID on the
next import), and their year level and group changed in their panel, with an offer to move
them; new Settings tab "Year levels and groups". Home "Move or swap" asks which and a swap
shows both lockers first; marking a held locker out of service offers to move the student.
Lock resets have tick boxes, Tick all, "Mark N as reset" and Print this list. Read-only
screens say who is editing and why codes and letters are locked (decision 22). After
allocating, Print labels and Print letters buttons; after an import, "Give out lockers now".
The updater never restarts during a print or import. Letters show a progress bar and Cancel.

**Simple schools (7 Oct 2026, merged).** Decision 23. Also: no Show code button where the
lock has no code; the Year level list includes year levels current students already have;
Allocate hides "Issue a code now" when no drafted locker takes a code; "School details"
ticks once the school has a name.

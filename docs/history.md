# Locker Manager: build history and full decision notes

Moved out of CLAUDE.md on 10 December 2026 so that file holds only what still shapes
day-to-day work. Nothing here was deleted; it is the record of how the app was built
and the full wording of each decision. CLAUDE.md keeps a one-line version of each
decision under the same number.

## Decisions, full wording (as at 29 October 2026)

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

## Lessons carried over from Dave's other desktop apps

All of these are now enforced by `.github/workflows/release.yml` (jobs `verify-version`
and `create-draft`, `mac.identity` on the command line) and `.github/release-notes-template.md`.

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

## Milestones M1 to M8 and the fixes after them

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

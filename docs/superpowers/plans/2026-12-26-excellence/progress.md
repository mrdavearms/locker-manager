# Progress: excellence plan

Read `plan.md`, `decisions.md` and `waiting-on-dave.md` before continuing after any break.
Branch: `excellence/integration`. Restore point: branch `backup/pre-excellence` (ef14b4b).

| Task | State | Evidence |
|---|---|---|
| 1 Record plan and rules | DONE | commit d8d256a; format and student-data checks pass |
| 2 Clean install and baseline | DONE | `npm ci --ignore-scripts --allow-remote=root`; Electron 44.9.1; `npm run check` 633 of 633; build passes; self-test passed (26 Dec) |
| 3 Security patch updates | DONE | papaparse 5.7.2, vite 7.3.8; `npm run check` 633 of 633 |
| 4 Screenshots and speed baseline | DONE (Sonnet) | cherry-picked from 6326df0; `npm run check` 633 of 633; 19 before-screenshots in `screens-out/before/` (not committed). Speed figures were taken on a busy Mac (load 60 to 88) and must be re-run: `PERF_LABEL=before npm run perf` |
| 5 to 7 File safety | DONE (Opus), merged | 11 commits, tip badee16. Fresh Opus review: no blockers; its findings fixed in three rounds. After the merge: `npm run check` 720 of 720; unsaved-close, datafile, open-backup, history, smoke, small-school, accessibility specs 24 passed; self-test passed |
| 20, 21 Design foundation | DONE (Sonnet), merged | commits abc7372, 9924927; after the merge: unit tests 637 of 637, accessibility, smoke and small-school specs 10 passed. One unit test hit its 10-second limit on the first run after the merge (load about 45) and all passed on the run made to identify it; the test was not identified. Watch for it on GitHub |
| 22 Screens pass 1 | DONE (Sonnet), merged | commits 5a21d8e to 4e56aea; builder ran every e2e spec (60 passed). After the merge: 638 of 639 unit tests (the known load-sensitive import test, below), accessibility, smoke and small-school 10 passed |
| 12 to 15 Accessibility part 1 | DONE (Sonnet), merged | commits 0c4bb06 to 37fa0c2; builder ran the whole e2e suite (66 passed). After the merge: `npm run check` 648 of 648, seven specs 16 passed |
| 8 to 11 Privacy and imports | DONE (Opus), merged at fd43fc5; five review follow-ups building | fresh Opus review: no blockers. After the merge: 792 unit tests, lint, format, types, build pass |
| 16 to 19 Accessibility part 2 | DONE (Sonnet), merged; `accessibility.spec.ts` is UNRUN until GitHub | commits e963f3c, 74527bb, 0b812e2, 08b2834. After the merge: `npm run check` 740 of 740, build passes. New colours not yet looked at |
| 30 Faster checks on GitHub | DONE (Sonnet), merged | commit e40d822; 740 unit tests after the merge. The workflow is proven once GitHub runs it |
| 26, 27 Leavers and fixed padlocks | DONE (Opus), merged; e2e specs `leavers`, `fixed-padlock` UNRUN until GitHub | commits 3241532, e608766. Nobody has seen these screens yet |
| 28 Replace this lock | DONE (Opus), merged with its follow-up 48d2c1f | 884 unit tests after the merge; e2e `replace-lock` UNRUN until GitHub |
| 24 Website matches the app | DONE (Sonnet, download page added here), merged | `siteFonts` test covers every page; nobody has seen the pages in a browser yet |
| 25 Teal icon proposal | DONE (Sonnet), merged; the choice is Dave's | `docs/design/icon-proposal/preview.png` |
| 23 Screens pass 2 | DONE (Opus), merged; UNSEEN until GitHub's pictures arrive | 898 unit tests after the merge; e2e `locker-tiles`, `small-window` UNRUN until GitHub |

Notes for whoever continues:

- npm 12 refuses the `xlsx` package (it comes from the SheetJS website) unless the install is
  run as `npm ci --ignore-scripts --allow-remote=root`. Every worktree needs that command.
- A plain `npm ci` deletes `node_modules` and then fails. Never chain commands after it
  without `&&`.
- From Task 4 on, the coordinator does no task work itself (Dave, 26 Dec): every task goes to
  a helper on Sonnet, Opus or Haiku.
- A helper's worktree is sometimes cut from `main`, not the work branch. Each brief tells the
  helper to fast-forward to `excellence/integration` first.
- The screenshot fixture has no lockers in use, so in-use tiles and letter previews are not
  shown. Fix inside Task 23 (screens pass 2) so the after-set shows them.
- Known load-sensitive test: `tests/unit/import.test.ts` "a small file that declares a huge
  sheet is read quickly" takes 10.3 to 10.8 s against a 10 s limit when the Mac's load is
  above about 35. It passed at the clean baseline. It is not edited and not re-run to green;
  GitHub's run is the judge. No import code has changed.
- New on-screen wording from Task 22 for Dave to glance at: History "Nothing in the history
  yet", Letters "Each letter is previewed here.", Settings "Pictures you add are listed here."
- Not yet done from Task 22: "Locks to reset" on Home shows several primary buttons
  (`lockers/LockerActions.tsx`); pick up in Task 23.
- Speed baseline re-taken on a quiet Mac (load 3) on the untouched code: `perf-out/before.json`
  (not committed). 2,000 students: open 33 ms, save 36 ms, students list 24 ms, allocation
  1,236 ms, export 619 ms.
- ESLint also walks `.claude/worktrees/`. A check run while a helper deletes a file there
  fails with ENOENT. Run the merged check when no helper is mid-edit, or re-run once.

## Paused 26 Dec 2026, about 4 pm

Dave asked to wrap up because test windows were taking focus from his work. Both helpers
were stopped. The work branch holds only finished, checked work (Tasks 1 to 7, 12 to 15,
20 to 22). Not started: Tasks 23 to 28 and 30 to 33, the draft pull request, the final
`/code-review` and `/security-review`. To resume: finish the two stopped branches above
(each needs its own check run, and Stream B a fresh Opus review), then continue the plan.
Before resuming, find a way to run the end-to-end tests without taking focus, or run them
only on GitHub.

## Resumed 26 Dec 2026, about 4.15 pm

Dave chose to finish with window tests on GitHub only (see decisions.md). Both stopped
helpers were resumed with that rule. Until the draft pull request runs, anything merged
after this point is proven by unit tests only; the final report must say so.
- From about 4.25 pm on 26 Dec the coordinating session runs on Opus 5.6, not Fable.
- Weekly limit at 4.30 pm: 71% of all models. Dave's extra usage is off. Start no new helper
  at 90% or above; write down the state and stop. Order: privacy merge, draft pull request,
  leavers (26), padlocks (27, 28), documents (32); then 23, 25, 31 and stretch work.
- Draft pull request: https://github.com/mrdavearms/locker-manager/pull/16 from
  `excellence/review`. That branch is a separate one-commit snapshot of the work branch, made
  because `waiting-on-dave.md` must stay local: never push `excellence/integration`. To
  refresh it: in a worktree on `excellence/review`, `git read-tree -m -u HEAD
  excellence/integration`, remove `waiting-on-dave.md`, commit, push.
- First GitHub run of pull request 16: Windows 86 passed, 5 failed; Mac 87 passed, 5 failed. All
  failures came from the stricter `accessibility.spec.ts` and were real: locker panel list
  structure, two 20 px tick boxes, a 4 px grab area on the label layout (fixed in 2b89be6), and,
  once on the Mac, late text colours after a change to dark with reduced motion on.
- Chance failure fixed: "labels and lists have the locker once" searched random IDs for a 4-digit
  code (about 13% false failures). It now checks only what a label prints.
- Second GitHub run (862c9c2): 95 passed on each of Windows and Mac, including `leavers`,
  `fixed-padlock`, `replace-lock`, `pin-wait` and `import-cut-off`. One failure on both: a tick box
  half behind the bottom bar in a small window (a false alarm; the size check now measures again in
  the middle of the window, and a new test proves it still finds small buttons). One test on the Mac
  failed once: the tour dialog was measured in the first frame of its opening animation (fixed).
- First look at GitHub's pictures (e0feea1, 33 pictures). Good in light and dark. Faults found and
  fixed: the bottom bar sat on top of open dialogs (already in 0.13.4); the Students table lost its
  Locker column beside an open student (the Student ID column now steps aside); a long computer name
  squeezed the app's name; Labels had smaller round buttons than Letters. The allocation draft was
  missed by its picture, so it is still UNSEEN until the next run.
- Task 32 (documents) merged after review. README and website sentences that are true only once
  this work is released are listed in the final report.
- Task 31 merged: no forgotten awaits in all 118 files of `src/main`; no app code changed. The rule
  does not catch a call marked `void`, or one that ends in `.catch(...)` with no `await`.

## Final reviews and the third GitHub run, 26 Dec 2026, about 6 pm

- Final `/code-review` (high): three important findings, all fixed with tests first (68fee09,
  23fd6ca, 5436387).
- Final `/security-review` (one fresh Opus reviewer, reading only): nothing HIGH or MEDIUM in the
  new work. It pointed out one older gap, now fixed (0705b91): the code of a lock on no locker
  could be printed on the reset checklist without edit mode, the PIN or a reveal line.
- Third GitHub run (bd722f2): 101 passed and 1 failed on each of Windows and Mac, 1 skipped on
  Windows. The failure was a new test that never measured anything (its code was given as text);
  corrected with the same check and limit. One Mac test failed once and then passed: the line
  "More lockers to the right" moved the grid down 26 px just after it was drawn. Fixed in the app
  by measuring before the first paint; the test is unchanged.
- The new pictures showed a new screen opening part-way down; fixed (ab90f4d).
- Speed after the work (2,000 students): open 32 ms, save 31, students list 24, lockers list 23,
  allocation 1,174, export 594. The same as before within normal variation.
- No Electron self-test has run on Dave's Mac since the file-safety merge.
- Fourth GitHub run: 51924060364 for 72f95ee on `excellence/review`, started 5.49 pm. Result not yet
  read. Still to do: read it, look at its 33 pictures (allocation draft above all), copy them to
  `screens-out/after/`, then write the final report.
- Fourth GitHub run (72f95ee) failed before any end-to-end test ran. Cause 1: a real timing fault in
  `parseInWorker.ts`: a worker's failure can overtake the rows it sent first (52 of 1,600 tries on
  Node 22). Fixed by deciding at the worker's `exit`. Cause 2: the picture script wanted the whole
  draft heading in view and got 99.1% (pixel rounding); it now asks for 90%.

## Finished: the fifth GitHub run, read 27 Dec 2026

- Run 51925047076 for 6f75ad8 passed first time: all five jobs. End-to-end tests: 106 passed on
  the Mac; 105 passed and 1 skipped on Windows. Unit tests: 926 on the Mac; 923 passed and 3
  Mac-only skipped on Windows and Linux. Registration service: 36 passed.
- The tested commit matches the work branch at 0d4d93d except for `waiting-on-dave.md`, which is
  kept private.
- All 33 pictures looked at, light and dark, and copied to `screens-out/after/`. No new faults.
  "218 in use, 8 spare, 3 out of service or reserved" adds to 229 for 228 lockers on purpose: a
  reserved locker that a student still holds is counted in both (tested in `lockerState.test.ts`).
- Not done: a self-test of a packaged app, real printers, a school PC, a real shared folder.
  Merging and releasing are Dave's.
- Released on 27 Dec 2026 as v0.14.0 (851cb70, bd5ea80). Pull request 16 was closed, not merged: the
  same files went to `main` as one commit.

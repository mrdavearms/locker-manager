# Decisions log: excellence plan

Dave approved the plan on 26 Dec 2026 ("Approve the plan"), in answer to "Do you approve the
plan, with the public draft pull request for Windows and Mac testing?".

| Date | Decision | Why |
|---|---|---|
| 26 Dec | This session coordinates; the other LockerManager session stays stopped. | Two coordinators in one repository collide. |
| 26 Dec | File-safety and code-privacy fixes may be made on the work branch. Updater, release workflows, migrations, data-file format, registration service, signing, `managed.ts` and the app icon are not edited. | Dave's default; see plan "Hard limits". |
| 26 Dec | Features: leavers and padlocks. Notes, past holders and others are stretch work. | Dave's default. |
| 26 Dec | Visual: keep "Enamel and steel" and finish it. A teal icon is a proposal only. | Dave's default. |
| 26 Dec | Money limit A$0. | No task needs a paid service. |
| 26 Dec | Models: coordinator on the session model, High-risk tasks on Opus, clear tasks on Sonnet (`plan-builder`), mechanical jobs on Haiku. Two builders at a time. | Dave asked for less Fable and less load on the Mac. |
| 26 Dec | The work branch is pushed and the draft pull request opened only after Streams A and B are integrated. | The repository is public; Tasks 8 and 9 describe two small privacy weaknesses, so they are fixed before the branch is visible. |
| 26 Dec | Review follows `sonnet-build`: a fresh Opus review for Streams A and B at integration, then one `/code-review` (high) and one `/security-review` on the branch. No review per task. | Dave's standing rule; his brief asked for more, and the difference was put to him in the plan. |
| 26 Dec | "Phone sizes" from the brief are replaced by a 900 by 640 window and 200% text. | Desktop app only. |
| 26 Dec | The permission settings were not pasted before the start, so the plan's deny list is followed by hand. | Claude must not edit its own permission settings. |
| 26 Dec | Nothing that opens a window runs on Dave's Mac: no Playwright, no screenshots, no Electron self-test, no `npm run dev`. Helpers use unit tests, type-check, lint and build only. End-to-end tests run on GitHub through the draft pull request. | Dave: test windows were taking focus and stopping him working. He chose "finish it, tests on GitHub". |
| 26 Dec | The PIN wrong-try count is keyed on a value derived from the stored PIN record, not on `file_id`. | A practice copy keeps the PIN but gets a new `file_id`, which gave fresh guesses. |
| 26 Dec | The public branch is `excellence/review`, a combined commit without `waiting-on-dave.md`. | That file lists settings only Dave can change, and Dave was told no unfixed weakness would be published. |
| 26 Dec | "Mark all as left" sends each student with the locker shown for them. Anyone no longer a possible leaver, or now holding a different locker, is skipped; if nobody qualifies it refuses. | It never frees a locker the person was not shown, including when a conflict merge repeats it. |
| 26 Dec | Pull requests also run a "Screenshots to look at" job on GitHub (SYNTHETIC demo data, pictures kept 7 days). | Screens can be checked without opening a window on Dave's Mac. Easy to remove: one job in `ci.yml`. |
- 26 Dec 2026: the forgotten-await lint rules cover all of `src/main`, including the updater and
  registration folders. The plan left those two out in case they had hits needing edits. They had
  none, so covering them edits no file there. To undo: switch the two rules off for those folders
  in `eslint.config.js`.
- 26 Dec 2026: the accessibility test measures a "too small" control again after scrolling it to the
  middle of the window, because a control half behind the bottom bar was reported by mistake. A new
  test proves that buttons which really are too small are still found.
- 26 Dec 2026: the stretch items S1 to S6 are not built. They would change screens and High-risk
  files that have already had their final reviews. They go in the final report as next steps.
- 26 Dec 2026: the older gap found by the security review (codes of locks on no locker) was fixed
  here, not left, because it makes code privacy stricter and the change is small. To undo: revert
  0705b91.

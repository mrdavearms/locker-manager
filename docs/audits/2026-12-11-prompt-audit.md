# Prompt audit: Claude Code configuration for Locker Manager

11 December 2026. Run with the `prompt-audit` subcommand of Anthropic's bundled `claude-api` skill
(Claude Code 2.1.341), which is what `/doctor prompt-audit` hands off to. Dave approved all five
hunks the same day and they were applied; findings 3, 7 and 8 were only flagged and are unchanged.

## Assumptions

- **Project root:** `/Users/davidarmstrong/Antigravity/LockerManager`.
- **Scope:** the configuration that loads into sessions in this project:
  - `CLAUDE.md` (project), `../CLAUDE.md` (`~/Antigravity/CLAUDE.md`, ancestor), `~/.claude/CLAUDE.md`
  - `~/.claude/skills/*/SKILL.md` (7 skills: clearview-promo-video, codebase-to-course,
    japan-recipe-notes, modern-web-guidance-review, security-audit, sonnet-build, work-calendar-mail;
    `synced` holds no SKILL.md)
  - `~/.claude/agents/plan-builder.md`, `~/.claude/output-styles/plain-english.md`
  - the project memory files under `~/.claude/projects/.../memory/`
  - No `rules/` or `commands/` files exist in either `.claude` folder.
  - Plugin skills and agents (Superpowers and others) are reported only, with no edits proposed.
- **Edits under `~/.claude` and `~/Antigravity/CLAUDE.md` affect every project** (every Antigravity
  repo for the second). `sonnet-build`, `plan-builder` and `codebase-to-course` are symbolic links into
  other repositories (`my-antigravity-skills`, `Codebase to Course`), so an edit there lands in those
  repositories.
- **Not audited:** the three `CLAUDE.md` copies under `.claude/worktrees/` (old git worktrees, each a
  separate checkout of an older commit; they load only in a session started inside that worktree).
- **Target model:** `claude-opus-5-5` for every file except `plan-builder.md`, which pins `sonnet`
  and is audited against `claude-sonnet-5-5`.
- **Git history:** not used. The project `CLAUDE.md` was rewritten in the same conversation that ran
  this audit (commit `d093214`), so its provenance is known; the other files are outside the project's
  repository.
- .env files, credential files, private keys, and a coding agent's settings and MCP files are outside
  this audit, so a prompt or model ID kept in one may not have been checked.

## Summary

The surface is in good shape. Yesterday's rewrites of `~/.claude/CLAUDE.md`, `sonnet-build` and the
project `CLAUDE.md` already removed the boosters, mandatory delegation and per-step reviews the
"Unhobbling agent harnesses" post warns about. What is left is mostly stale facts.

The three findings that matter most:

1. **Project `CLAUDE.md`, decision 25 says the Mac self-update is "Not yet proven on a real Mac".**
   The repository contradicts this: `scripts/release.sh` runs `npm run proof:mac`
   (`onward-mac.sh --two-updates`) on Dave's Mac before every release, and decision 28 in the same
   file says so. A model reading both is told two different things.
2. **`~/Antigravity/CLAUDE.md` says every Antigravity project has `npm run session:on`.** This
   project's `package.json` has no such script.
3. **`~/Antigravity/CLAUDE.md` says "All Antigravity apps follow the Test-First Branching Policy"
   and "Never push directly to `main` without testing on `test` first".** The same file's own tech
   stack table says Notch Panel and DropShelf work on `main` with no `test` branch, and this project's
   `CLAUDE.md` overrides it on purpose. Because the line is a prohibition, it is flagged, not rewritten.

Counts: Group 1 (dated prompt text) 3, Group 2 (configuration files) 5, Group 3 (tool descriptions)
not applicable, Group 4 (request config) not applicable: this project does not call the Claude API.

This audit did not run your code or prompts, so it has not measured what any change does on your
project. Test each change before you rely on it.

## Findings

### 1. Stale fact: Mac self-update "not yet proven"

- **Location:** `CLAUDE.md:158-160`
- **Evidence:** "Not yet proven on a real Mac: macOS 13+ App Management may block the swap. The first
  proof is the update proof for 0.11.1 (scripts/update-proof/mac.sh looks for `mac-self-install=yes`
  in the log)."
- **Pattern:** Group 2, volatile specifics; also contradicts decision 28 in the same file.
- **Why obsolete:** `scripts/update-proof/onward-mac.sh --two-updates` (run by `scripts/release.sh`)
  makes two real self-updates on a Mac and checks `mac-self-install=yes` each time.
- **Confidence:** High (the repository contradicts it).
- **Action:** `rewrite` (proposed only, as the rule for stale facts requires). See hunk A.

### 2. Stale fact: `npm run session:on` in every project

- **Location:** `~/Antigravity/CLAUDE.md:108-115` (Multi-Device Workflow)
- **Evidence:** "In any Antigravity project ... npm run session:on"
- **Pattern:** Group 2, volatile specifics.
- **Why obsolete:** `LockerManager/package.json` defines no `session:on` script. Other repos were not
  checked.
- **Confidence:** High for this project.
- **Action:** `rewrite`, affects every Antigravity project. See hunk B.

### 3. Conflict: test-first policy against repos that have no `test` branch

- **Location:** `~/Antigravity/CLAUDE.md:62` and `:68`, against the Notch Panel and DropShelf rows of
  the same file and `CLAUDE.md:74-77` here.
- **Evidence:** "All Antigravity apps follow the **Test-First Branching Policy**" / "**Never push
  directly to `main` without testing on `test` first.**"
- **Pattern:** Group 2, instructions that contradict each other.
- **Why:** three repos say they work on `main` with no `test` branch. Each repo's override is explicit,
  so behaviour is right today, but the parent line is wrong as written. `~/.claude/CLAUDE.md` already
  says it the accurate way: "Work on `test` in repos that have it".
- **Confidence:** High.
- **Action:** `flag`. The line is a prohibition, so the audit does not rewrite it. A wording that keeps
  the rule: "Repos with a `test` branch follow the Test-First Branching Policy. Never push directly to
  `main` in those repos without testing on `test` first."

### 4. Booster in a heading

- **Location:** `~/Antigravity/CLAUDE.md:5`
- **Evidence:** "## GCP Projects (CRITICAL)"
- **Pattern:** Group 1a, pressure language (Boosters).
- **Why obsolete:** the next line already names the risk and the action (verify the project before
  creating secrets, triggers or deployments). The caps marker adds no information and current models
  over-apply it.
- **Confidence:** Medium.
- **Action:** `rewrite` to "## GCP Projects", keeping line 7 as it is. See hunk C.

### 5. Booster capitals in a skill body

- **Location:** `~/.claude/skills/codebase-to-course/SKILL.md:92`, `:185`, `:227`
- **Evidence:** "NEVER reuse the same metaphor", "ALWAYS tooltip acronyms on first use", "NEVER Inter,
  Roboto, Arial, or Space Grotesk"
- **Pattern:** Group 1a, pressure language (Boosters).
- **Why obsolete:** each rule is already specific, and two carry their reason. Capitals make the model
  over-apply them. The named-fonts list on line 227 is the useful kind of design direction (it names
  the defaults to avoid), so it stays; only the capitals go.
- **Confidence:** Medium.
- **Action:** `rewrite`, affects every project. See hunks D1 to D3.

### 6. History narrative at the top of `sonnet-build`

- **Location:** `~/.claude/skills/sonnet-build/SKILL.md:8-12`
- **Evidence:** "Rewritten 10 Dec 2026 ... The first version scripted every step so a Sonnet builder
  never chose anything, sent every task to Sonnet, and reviewed every task on Opus."
- **Pattern:** Group 2, history narratives.
- **Why:** the description of the old version is archaeology the model does not need. The reason
  (forced hand-offs and per-step reviews cost more for no gain) is context and stays.
- **Confidence:** Medium.
- **Action:** `rewrite`, affects every project. See hunk E.

### 7. Gap: no `## High-risk files` section in this repo

- **Location:** `~/.claude/skills/sonnet-build/SKILL.md:20-28` against `CLAUDE.md`
- **Why:** `sonnet-build` expects a High-risk files list in each repo's `CLAUDE.md`, and asks Dave to
  approve one when it is missing. This repo has none, so the next written plan will stop to ask.
  Candidates from this repo: `src/main/registration/`, `src/main/codes/`, `src/main/privacy.ts`,
  `src/main/update/`, `src/main/db/migrations/`, `src/main/db/schemaGuard.ts`,
  `scripts/check-no-student-data.mjs`, `.github/workflows/release.yml`, `registration-service/`.
- **Confidence:** High that the section is missing.
- **Action:** `flag`. The list is Dave's decision.

### 8. Banned-word list in the output style

- **Location:** `~/.claude/output-styles/plain-english.md:53`
- **Evidence:** "Do not use these words: lands ..., delve, leverage, robust, ..."
- **Pattern:** Group 1e, prohibition clusters with no stated reason.
- **Why:** low confidence. The style file explains the goal (read once, no invented nouns) nearby, and
  Dave wrote the list against habits he saw. Keep unless the words stop appearing anyway.
- **Confidence:** Low.
- **Action:** `flag`.

## Checked and left alone

- `japan-recipe-notes` line 39, "Double-check every Japanese name": names a specific check (the word
  on the shelf label), so it is context, not a verification ritual.
- `plan-builder.md` "Hard limits": boundaries for a builder agent (no pushes, no weakened tests, stop
  after two failures). They match what the post says to keep.
- Approval rules ("Ask Dave before merging `test` into `main`", "never send" mail, "ask Dave first" on
  video design): each names the action and the reason. They stay.
- Project `CLAUDE.md`: no boosters, no scripted steps; Gotchas and boundaries carry their reasons.
  Every other path it names exists (the short paths `onboarding/Tour.tsx` and `portable/workbook.ts`
  resolve under `src/renderer/src/` and `src/main/`).

## Plugins (report only, no edits)

- **Superpowers `using-superpowers`**, injected at every session start: "EXTREMELY_IMPORTANT", "YOU DO
  NOT HAVE A CHOICE. YOU MUST USE IT.", a rule to invoke a skill on "even a 1% chance", and a "Red
  Flags" table against skipping skills. This is the post's Boosters and Fixed process guidance in
  their strongest form, and it loads in every project. Your ClearView session was reviewing the
  Superpowers and GSD load; GSD is no longer installed.
- **`superpowers:brainstorming`** description: "You MUST use this before any creative work". Trigger
  text may carry some urgency, but this one fires on almost any request.

A note on boosters: if Claude's work looks shallow after they are removed, raise the effort level
for that session rather than adding the emphasis back.

## Proposed diff

Applied 11 December 2026. One hunk per finding.

### Hunk A: `LockerManager/CLAUDE.md` (finding 1)

```diff
-    and restarts into the new version (`installAtStartup`), with Skip for now. Not yet proven
-    on a real Mac: macOS 13+ App Management may block the swap. The first proof is the update
-    proof for 0.11.1 (scripts/update-proof/mac.sh looks for `mac-self-install=yes` in the log).
+    and restarts into the new version (`installAtStartup`), with Skip for now. `npm run
+    proof:mac` proves two self-updates in a row on a real Mac before every release
+    (decision 28); other Macs' App Management settings may still block the swap.
     Mac copies of 0.10.0 or older still need one manual install.
```

### Hunk B: `~/Antigravity/CLAUDE.md` (finding 2, affects every Antigravity project)

```diff
-# In any Antigravity project
+# In an Antigravity project whose package.json defines session:on
 npm run session:on
```

### Hunk C: `~/Antigravity/CLAUDE.md` (finding 4, affects every Antigravity project)

```diff
-## GCP Projects (CRITICAL)
+## GCP Projects
```

### Hunks D1 to D3: `~/.claude/skills/codebase-to-course/SKILL.md` (finding 5, affects every project)

```diff
-... — but NEVER reuse the same metaphor across modules, and NEVER default to the "restaurant" metaphor (it's overused). ...
+... — but don't reuse the same metaphor across modules, and avoid the "restaurant" metaphor (it's overused). ...
```

```diff
-- Acronyms — ALWAYS tooltip acronyms on first use
+- Acronyms — tooltip each acronym on first use
```

```diff
-... (Bricolage Grotesque, or similar bold geometric face — NEVER Inter, Roboto, Arial, or Space Grotesk). ...
+... (Bricolage Grotesque, or similar bold geometric face; not Inter, Roboto, Arial or Space Grotesk). ...
```

### Hunk E: `~/.claude/skills/sonnet-build/SKILL.md` (finding 6, affects every project)

```diff
-Rewritten 10 Dec 2026 (Dave chose it after Anthropic's post "Unhobbling agent harnesses", 8 Dec 2026). The first
-version scripted every step so a Sonnet builder never chose anything, sent every task to Sonnet, and reviewed every
-task on Opus. Anthropic measured that forced hand-offs and a review at every step raise cost without raising
-accuracy. This version keeps what caught real problems (the senior review of the plan, the final review, security
-reviews) and drops the rest.
+Forced hand-offs and a review at every step raise cost without raising accuracy (Anthropic, "Unhobbling agent
+harnesses", 8 Dec 2026). So this skill keeps only the reviews that caught real problems: the senior review of the
+plan, the final review and security reviews.
```

# Dependabot alert triage, 8 December 2026

GitHub reported security alerts on the packages Locker Manager uses. Each alert was
checked against how this project uses the package. Where a safe fix existed it shipped in
**v0.13.4**; every other alert was dismissed on GitHub with a short comment pointing here.

Read this before acting on a Dependabot alert, so the same work is not done twice.

## What shipped in v0.13.4 (alerts closed as fixed)

| Package | From, to | Where it runs | Why it mattered |
|---|---|---|---|
| electron | 44.5.1 to 44.9.1 | The app itself | Stolen eMudhra certificates could let someone on the school's network pretend to be GitHub and offer a fake update. **Reachable.** |
| zod | 4.6.5 to 4.6.7 | The app | A settings file with a huge list of bad entries could use up memory. Possibly reachable. |
| websocket-driver | 0.7.5 to 0.8.3 | Registration service | Not reachable (Realtime Database code is never used). Fixed because the update was free. |
| fast-xml-parser | 5.11.2 to 5.12.1 | Registration service | Not reachable (Cloud Storage is never used). |
| cross-spawn | 7.0.6 to 7.1.2 | Registration service | Not reachable (Windows only; the service runs on Linux). |

The registration service was deployed with these on 8 Dec 2026. Tests: `npm run check`
(633 tests), `npm run test:electron`, `npm run test:e2e` (60 tests), a packaged
`--self-test`, the two-update Mac proof and the GitHub update proof all passed.

## Dismissed on GitHub (58 alerts)

"Reachable" means the flawed code can be run by input from a school, a registrant or the
internet, the way this project uses the package. Checked by reading our code and the
package's code unless marked "inferred".

| Package | Alert numbers | Where it runs | Reachable | Reason |
|---|---|---|---|---|
| tar 7.5.22 | 38, 39, 40, 42 to 47, 52 to 59, 66, 67 | Build machine only (electron-builder, node-gyp) | No | Unpacks only npm's own downloads on our build machines. Fix is tar 8, which electron-builder does not accept yet. |
| undici 6.29.0 and 7.30.0 | 12, 13, 27 to 33 | Build machine only (node-gyp; electron's installer) | No | Fetches only Node headers and the Electron download from known hosts at install time. Patch fixes (6.29.1, 7.30.1) are in range and arrive with the next routine update. |
| cross-spawn 7.0.6 | 50, 62, 63 | Build machine only (electron-builder, eslint) | No | Flaw is Windows argument handling with attacker-chosen arguments; the build passes only our own fixed commands. Fix 7.1.1 is in range and arrives with the next routine update. |
| fast-uri 3.1.8 | 5 to 8 | Build machine only (ajv inside electron-builder) | No | Checks only our own electron-builder.yml. Fix 3.1.9 is in range. |
| minimatch 9 and 10 | 49, 51 | Build machine only (electron-builder, eslint) | No | Matches only our own file patterns. Fix is minimatch 11. |
| uuid 8.3.2 | 2 | The app, through exceljs | No | Flaw is in v3, v5 and v6 with a buffer; exceljs only calls `v4()`. Fix would need an older exceljs. |
| glob 7.2.3 | 64 | The app, through exceljs | No | exceljs writes zips by appending entries and reads them with `unzip.Parse`; it never calls glob, and neither do we. Fix is glob 14. |
| glob 10.5.0 | 69, 80 | Registration service, through firebase-admin (rimraf) | No (inferred) | Optional Google Cloud helper code that never sees a registration. Fix is glob 13 or 14. |
| minimatch 9.0.9 | 68, 71 | Registration service, through glob above | No (inferred) | As above. Fix is minimatch 11. |
| nodemailer 8.0.11 | 14 to 25, 34 to 36 | Registration service | No | Every address passes Zod's strict `.email()` (no quotes, comments, angle brackets, semicolons or commas; at most 200 characters) before nodemailer sees it, tested on 8 Dec 2026. The service sends only through Gmail over TLS and never uses `raw`, DKIM, or file or URL content. Fix is nodemailer 10, two major versions on. |

GitHub dismissal reasons used: "Vulnerable code is not used" for the app and registration
service rows; "Risk is tolerable" for the build-machine rows.

## When to look again

- **A new alert** on a package in this table is a new advisory. Check it the same way; do
  not assume the old answer covers it.
- **electron, electron-updater, electron-builder, sql.js, exceljs**: treat any change as
  high risk, because the updater is the only way fixes reach schools. Every release runs the
  update proof (CLAUDE.md, decision 28).
- **Next routine dependency update**: `npm update cross-spawn undici fast-uri` takes the
  in-range patch fixes above. Run the full release checks, because they sit inside
  electron-builder.
- **nodemailer 10**: do it as its own change in `registration-service/`, with a real test
  email, then deploy (`firebase deploy --only functions --project locker-manager-reg` from
  that folder; `npx firebase` does not work, it finds Google's code library instead).
- **After each exceljs or firebase-admin bump**: re-check the uuid, glob and minimatch rows.

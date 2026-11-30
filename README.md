# Wakaba OS: HR people-management and job board

Created by Sourav Paul. Single-page app (HTML/CSS/JS, no build step).

## What is in this package
| Path | What it is |
|---|---|
| `claude-artifact/wakaba-os-page.html` | The production page. This is the file published on claude.ai as an Artifact. It needs the Artifact runtime (database, user, AI). |
| `standalone/index.html` | The same app with a local-storage stand-in for the runtime. Opens on any web host or from disk. Single browser only, no AI. Good for demos and evaluation. |
| `sample-data/sample-data.json` | 20 jobs, 8 clients, 18 candidates, 3 child users, leave, attendance and holidays. |
| `tests/` | The automated audit suite (Playwright). |
| `source/attendance-leave-module.js` | Readable source of the attendance, leave and holiday module (already inlined in the page). |
| `docs/db-interface.md` | The storage interface and collections, for moving to your own backend. |
| `AUDIT-REPORT.md` | Results of the quality audit and known limitations. Read this before go-live. |

## Deploy option A: claude.ai Artifact (recommended, how it was built)
1. In a Claude conversation, attach `claude-artifact/wakaba-os-page.html` and ask Claude to
   publish it as an Artifact with the `db`, `user` and `sample` capabilities.
2. Open the link as the owner and create the super user.
3. Share the artifact only with the people who need it (they must be able to open it to log in).
4. Optional: load sample data through Claude (`ArtifactData` batch from `sample-data.json`).

## Deploy option B: static hosting (demo, one browser)
Upload `standalone/index.html` to any static host (Netlify, GitHub Pages, S3, any web server)
or open it directly. Add `?demo=1` to the URL on first open to load the sample data.
Data stays in that browser only. Clear site data to reset. No AI assistant.

## Deploy option C: your own production backend
The app only needs the small storage interface in `docs/db-interface.md`.
Implement it against a real backend with server-side authentication and access rules,
then replace `standalone/shim.js`. Do this before using the app with people you do not trust
(see "Security" in AUDIT-REPORT.md).

## First run
1. Open the app as the owner, create the **super user**.
2. Users tab: create child users. A password is shown once; share it with the user.
3. Post jobs, assign them, set leave buckets (Leave buckets tab), upload holidays (Holidays tab).
4. Child users log in: login = punch in, logout = punch out.

Demo child logins (sample data only): `rahul.s`, `priya.m`, `amit.d`, password `demo1234`.
**Delete the sample users and change the passwords before real use.**

## Running the tests
```
cd tests
npm install            # installs Playwright
npx playwright install chromium
npm test               # builds test.html and runs all three suites
```

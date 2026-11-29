# AI Academic Deadline Planner (ISE-Project)

A web app (PWA) that helps a student see when to start each assignment, based on the hours they can study each day. It is built with a disciplined AI-Native, vertical-slice workflow (FAST-NUCES, Deliverable 4). The repository also holds the approved context (PRD, architecture, ADRs, agent.md), the versioned plans (`plans/`), the decision log, and the evidence files (`evidence/`).

## What you need

- Node.js and npm (tested on Windows 11 with Node 24.x) and Git.
- **No Docker.** The database is PostgreSQL started by the npm package `embedded-postgres`.
- **Do not run any of the commands as Administrator.** PostgreSQL refuses to start with administrator rights ("Execution of PostgreSQL by a user with administrative permissions is not permitted"). Use a normal Command Prompt or terminal.
- On Windows, if PowerShell blocks `npm`, use Command Prompt.

## Start the app

Open three terminals in the repository root. Use `--prefix`; never run `npm install` in the root.

1. **Install (once):**
   - `npm --prefix server install`
   - `npm --prefix client install`
2. **Terminal 1, the database:** `npm --prefix server run dev:db`
   Wait until it says it is ready to accept connections. It listens on port 5432. The data is kept in `server/.pgdata/dev` (not in Git).
3. **Load the sample data (once, and again after midnight):** `npm --prefix server run seed:sample`
   This needs the database from step 2 to be running. It can be run again safely.
4. **Terminal 2, the server:** `npm --prefix server run dev`
   This builds the server with `tsc` and runs `node dist/main.js` on port 3000. It does not watch for changes: stop it with Ctrl+C and start it again after you change code or switch branch.
5. **Terminal 3, the client:** `npm --prefix client run dev`
   Open http://localhost:5173 in Chrome. Sign in or create an account; choose **Continue with demo data** to open the seeded Demo Student. The demo session is no longer created automatically.

## Test and check

- **Server tests:** `npm --prefix server test`. Each run starts its own empty, throwaway embedded PostgreSQL, so you do not need `dev:db` for the tests. Lines starting with `ERROR:` in the output are PostgreSQL rejecting bad rows on purpose in the negative tests. On some machines Vitest does not exit by itself after its summary; press Ctrl+C.
- **Module boundaries:** `npm --prefix server run check:boundaries` (dependency-cruiser; a warning about a global install is not a violation).
- **Client build:** `npm --prefix client run build`

### Local account authentication

Password accounts use the server-side PostgreSQL database and migration `0015_password_accounts.sql`. Registration requires a valid email identifier, a display name, and a 12–128 character password. The password is stored as a versioned scrypt hash, and ten consecutive login failures lock an account for 15 minutes. Set `COOKIE_SECURE=true` when serving over HTTPS; production mode also marks the session cookie Secure.

This D4 build has no email delivery, mailbox verification, password reset or account-recovery service. Do not use it for real student accounts until those controls and operational review are in place. The planner's date calculations currently use `Asia/Karachi`.

Last full run on `main` (Ahmad, Windows, 2026-11-29, commit `4094927`): server tests 24 files, 213 passed; boundaries no violations (92 modules, 256 dependencies); server and client builds succeeded (client 41 modules). Details: `evidence/Test-Evidence.md`.

## Sample data

The sample data (5 courses, 56 assignments, availability, ratings, reports, subtasks) is marked "Sample data" in the app. Its dates follow today's date, so **run `npm --prefix server run seed:sample` again after midnight**. With the default 4 hours a day, many assignments show a shortage instead of a start-by date; the Technical Writing case is set up to show a possible-imbalance notice (covered by `sample-demo.test.ts`). More availability changes the start-by results.

## How the code is organised

A modular monolith: 11 backend modules in `server/src/` (api-layer, planning-core, sync-engine, classroom-adapter, calendar-adapter, ai-adapter, notification-scheduler, credential-handling, data-access, push-gateway, oauth-client), each with one public `index.ts`. Only `data-access` uses PostgreSQL. The API Layer imports Planning Core (and only `sessions` from data-access); Planning Core imports data-access only. The rules are enforced by `npm --prefix server run check:boundaries`. Each feature ("slice") lives in its own folder under `server/src/<module>/<slice>/` and `client/src/features/<slice>/`. The client is React with Vite. API rules are in `docs/design/api-contract.md`.

## What is built on `main` (as of 2026-11-29)

Merged on `main`:

- Setup: E-01 walking skeleton, E-02 demo session, E-03 design artefacts and database migration, E-04 sample data, E-05 assignment list and detail screens.
- S-01 daily study availability, S-02 course ratings, S-03 start-by dates, S-04 shortage suggestions and adjustable allocation, S-07 remaining-hours reports, S-08 assignment status, S-09 course-balance and start-by warnings, S-10 student-entered deadlines, S-14 subtasks, S-15 study timer, S-16 search, filter and sort.

How each was checked is in `evidence/` (`Workflow-Evidence-Log.md`, `Test-Evidence.md`, `Quality-Gates-Checklist.md`). Slices that are merged but whose screens were not tried by hand are marked "not yet verified" there.

**Not built:** every other slice in `plan.md` that is not listed above (for example the reserve slice S-19), Google Classroom and Calendar sync, push notifications and AI features.

## Known limits

- S-09: the "confirmed Not Started" warning (FR-08-AC5) is covered by automated tests with a fixture flag only, because the balance-warnings service always passes `notStartedConfirmed: false` (`server/src/planning-core/balance-warnings/service.ts`); it cannot appear on real data.
- NFR-01 (list and start-by in under 3 seconds for up to 50 assignments) was measured on the Vite dev server with 56 sample assignments: slowest page load 585 ms. NFR-04 (7 days of availability and ratings in under 5 minutes, unaided) had one valid unaided run of 1 min 15 s; a small sample. NFR-02 and NFR-03 were not measured.
- The wireframe team review (`docs/design/wireframes.md` section 13) has not been held.
- Some decisions are still to be written into `decision-log.md` (see `evidence/Quality-Gates-Checklist.md`).

## Troubleshooting

- **`dev:db` says `.pgdata/dev` exists but is not empty** and no postgres is running: delete the dev data folder with `rmdir /s /q server\.pgdata\dev`, then start `dev:db` again (this removes dev data only; run `seed:sample` afterwards). "lock file postmaster.pid already exists" means it is already running.
- **`seed:sample` says ECONNREFUSED 127.0.0.1:5432:** `dev:db` is not running.
- **Port 3000 already in use (EADDRINUSE):** `netstat -ano | findstr :3000`, then `taskkill /PID <number> /F`.
- **Blank page or "slice is not defined":** stray merge lines (`slice/...`, `main`, `<<<<<<<`) left in a source file such as `client/src/App.tsx`. Remove them; the build and the tests are the reliable check.
- **After switching branch:** restart the server (`npm --prefix server run dev`), because it does not watch for changes.

## Documents

`PRD.md`, `architecture.md`, `ADR-001` to `ADR-006`, `agent.md`, `plan.md` and `plans/`, `decision-log.md`, `slices/` (one card per slice), `docs/design/` (data model, API contract, wireframes), `evidence/` (workflow log, test evidence, quality gates, contribution log).

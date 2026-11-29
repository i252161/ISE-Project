# Quality Gates Checklist (D4 Gates 1–5)

**Project:** AI Academic Deadline Planner (D4)
**Required by:** Testing Instructions and Quality Gates (D4), section "Quality Gates".

## How to use this checklist

- Copy the "Per-slice record" table once for each slice and tick the boxes only after the check has really been done.
- Link the evidence in each row (a `Test-Evidence.md` row, a `Workflow-Evidence-Log.md` row, or a commit).
- These course gates (1–5) are **not** the feasibility tests called "Gates 1–3" in `decision-log.md`. In `plan.md` those are renamed F1–F3.
- During the demo the team may be asked to show how a slice passed its gates, so keep failed attempts and re-tests.

## Gate definitions (from the D4 Testing Instructions)

| Gate | When | Minimum pass condition | If the gate fails |
|---|---|---|---|
| Gate 1: Slice Readiness | Before implementation | The slice has clear scope, linked requirement(s) and acceptance criteria | Clarify or update the plan, PRD or context before coding |
| Gate 2: Functional Verification | After the slice is implemented | Core behaviour works; important negative cases are handled; relevant EP/BVA cases pass where they apply | Revise the slice and repeat testing |
| Gate 3: Architecture / Constraint Check | Before integration | No obvious violation of the architecture, ADRs, AGENTS.md or agreed constraints | Revise the implementation, or update the approved artefacts if the design legitimately changed |
| Gate 4: Regression / Integration Check | Before accepting the slice | The new slice does not obviously break previously accepted functionality and integrates correctly | Fix the integration issue before acceptance |
| Gate 5: Final Product Check | After all planned slices | Main end-to-end flows work; the promised scope is demonstrable; important edge cases and selected NFRs are reasonably verified | Resolve critical failures before the final demo |

## Per-slice record (copy for each slice)

**Slice:** ________ **plan.md version:** ________

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☐ | | |
| 1 | Requirement IDs linked | ☐ | | |
| 1 | Acceptance criteria clear | ☐ | | |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☐ | | |
| 2 | Core behaviour checked by a team member | ☐ | | |
| 2 | Important negative cases checked | ☐ | | |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☐ | | |
| 3 | Boundary check (dependency-cruiser) passes | ☐ | | |
| 3 | Only the 11 agreed backend modules/interfaces used | ☐ | | |
| 3 | No prohibited technology (agent.md §7.1) | ☐ | | |
| 3 | Only the Data Access Layer touches PostgreSQL | ☐ | | |
| 3 | Any design change recorded in the ADR or decision log | ☐ | | |
| 4 | Previously accepted slices re-checked | ☐ | | |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | | |

## Final product record (Gate 5)

| Check | Done? | Evidence link | Notes |
|---|---|---|---|
| Main end-to-end flows work | ☐ | | |
| Promised (committed) scope is demonstrable | ☐ | | |
| Important edge cases checked | ☐ | | |
| Selected NFRs measured (for example NFR-01 timing, NFR-04 onboarding), with actual values recorded | ☑ | `Test-Evidence.md`, rows "NFR-01-AC1" and "NFR-04-AC1" | NFR-01: slowest 585 ms against a 3 s limit, 56 assignments, Vite dev server. NFR-04: one valid unaided run of 1 min 15 s against a 5 min limit; the first run (1 min 5 s) is not valid because help was given. Small sample, one person per run. NFR-02 and NFR-03 were not measured here |
| Critical failures resolved, or listed as known issues | ☐ | | |

## Record: S-01 Enter daily study availability

**Slice:** S-01 Enter daily study availability **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-01-availability.md` | In/out of scope stated |
| 1 | Requirement IDs linked | ☑ | `slices/S-01-availability.md` | FR-03 (AC1, AC3), BR-17, RG-42, DL-36, DL-41 |
| 1 | Acceptance criteria clear | ☑ | `slices/S-01-availability.md` | One criterion (invalid entry rejected, previous value kept) is marked "proposed" in the slice card; the API contract records it as approved E-03 behaviour |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | `decision-log.md` DL-36, DL-41 | |
| 2 | Core behaviour checked by a team member | ☑ | `Test-Evidence.md` S-01 rows; Workflow log rows 7 and 8 | Rehan ran the app in two browsers on 2026-11-28 |
| 2 | Important negative cases checked | ☑ | `Test-Evidence.md` S-01 rows | 24.5, 1.25, text rejected; previous value kept; no session gives 401 |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☑ | `Test-Evidence.md` S-01 rows | BVA -0.5, 0, 0.5, 23.5, 24, 24.5; EP 1.25, text, blank |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | Output below | |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `git status` / diff | New code only in `planning-core/availability/`, `api-layer/availability/`, `data-access/availability.ts`; no new module |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git status` | No `package.json` or lock file change; Vitest only |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | Code read by Rehan | SQL only in `data-access/availability.ts`; API Layer imports only `sessions` from data-access |
| 3 | Any design change recorded in the ADR or decision log | ☑ | Workflow log rows 7 and 8 | No design change. Note: `App.tsx` and `buildApp` (clock option) were edited beyond the marked line; recorded in the log |
| 4 | Previously accepted slices re-checked | ☑ | Output below | Full server suite after S-01: 5 files, 41 tests passed (31 earlier tests included) |
| 4 | Merged and runs from a clean start (migrations apply) | ☑ | PR #6 (merged) | PR #6 merged into `main`. Run by Rehan on `main` at `04c9566` (includes S-01), 2026-11-28: server tests 13 files, 113 tests passed; `check:boundaries` no violations (57 modules, 125 dependencies). No new migration was needed |

Gate 3 command output (run by Rehan, 2026-11-28, Windows):

    > npm --prefix server run check:boundaries
    > depcruise src --config .dependency-cruiser.cjs
    ✔ no dependency violations found (36 modules, 47 dependencies cruised)

## Record: E-03 Stage 3 design artefacts

**Slice:** E-03 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☐ | | |
| 1 | Requirement IDs linked | ☐ | | |
| 1 | Acceptance criteria clear | ☐ | | |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☐ | | |
| 2 | Core behaviour checked by a team member | ☐ | | Re-run on a Windows team machine by Claude for the reviewer; Subhan to confirm |
| 2 | Important negative cases checked | ☐ | | |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☐ | | |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, row "E-03 / Gate 3" | 27 modules, 21 dependencies, no violations |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | 11 module folders; `recalculate.ts` is a file inside Planning Core, exported through its `index.ts` |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git diff` | No `package.json` change; advisory lock is plain PostgreSQL |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | search for `from 'pg'` outside `data-access` | No matches |
| 3 | Any design change recorded in the ADR or decision log | ☐ | `api-contract.md` §1.1 | Version-checked write rule is in the contract; **still needs a decision-log entry (proposed DL-57)** |
| 4 | Previously accepted slices re-checked | ☐ | | No slice accepted yet |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | | Migrations apply from empty in the tests; tick after merge |

## Record: E-02 Demo Student session

**Slice:** E-02 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☐ | | |
| 1 | Requirement IDs linked | ☐ | | |
| 1 | Acceptance criteria clear | ☐ | | |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☐ | | |
| 2 | Core behaviour checked by a team member | ☐ | `Test-Evidence.md`, rows "E-02 / … (review)" | Re-run on a Windows team machine by Claude for Ali; tick when Ali confirms |
| 2 | Important negative cases checked | ☐ | | Negative tests exist (AC4 to AC9, AC14); tick after the team re-run |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☐ | | |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, rows "E-02 / Gate 3" and "E-02 / Gate 3 (review)" | Re-run in review on top of E-03: 32 modules, 35 dependencies, no violations |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | 11 module folders, none added; the API Layer imports only `sessions` from `data-access` (`api-layer/index.ts` line 3) |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git diff` | No `package.json` change; tests use Vitest; no cache, broker, queue or push transport added |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | search for `from 'pg'` outside `data-access` | No matches |
| 3 | Any design change recorded in the ADR or decision log | ☑ | `docs/design/api-contract.md` §0 | The only addition, the opt-in `Secure` cookie flag, is recorded in the contract. DL-27 and DL-44 unchanged |
| 4 | Previously accepted slices re-checked | ☐ | | No slice accepted yet; whole suite passes (31 of 31, 5 of 5 runs, in review) |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | | Migrations apply from empty in the tests; tick after merge |

## Record: E-01 Walking skeleton (setup task)

**Slice:** E-01 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/E-01-walking-skeleton.md` | |
| 1 | Requirement IDs linked | ☑ | `slices/E-01-walking-skeleton.md` | DL-29, DL-30, DL-44, DL-45, DL-46, DL-55 |
| 1 | Acceptance criteria clear | ☑ | `slices/E-01-walking-skeleton.md` | |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☐ | | No record that the TypeScript skill check (DL-42), required before E-01, was done |
| 2 | Core behaviour checked by a team member | ☑ | `Test-Evidence.md`, rows "E-01" and "E-01 … (re-run by Rehan)"; Workflow log row 21 | Rehan re-ran the database test, boundary check, server and client start and client build on `main`, 2026-11-29 |
| 2 | Important negative cases checked | ☑ | `Test-Evidence.md`, row "E-01 / Gate 3 forbidden import (re-run by Rehan)"; Workflow log row 21 | Rehan re-ran the forbidden import: the check failed with `not-in-allowed`, 2026-11-29 |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☑ | | Not applicable: E-01 has no user input |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, row "E-01 / Gate 3 boundaries" | No dependency violations (24 modules, 17 dependencies), local repository and fresh clone |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | Exactly 11 module folders, each with one `index.ts`; `main.ts` imports only `api-layer`; the API Layer imports only `sessions` from `data-access` |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `server/package.json`, `client/package.json` | fastify, @fastify/cookie, pg, react, react-dom; dev: typescript, vite, vitest, dependency-cruiser, embedded-postgres, type packages |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | `server/.dependency-cruiser.cjs` | `pg` and `embedded-postgres` are used only inside `data-access` |
| 3 | Any design change recorded in the ADR or decision log | ☐ | | Docker (DL-23) replaced by `embedded-postgres`: not yet recorded in `decision-log.md` |
| 4 | Previously accepted slices re-checked | ☑ | | Not applicable: E-01 is the first code merged |
| 4 | Merged and runs from a clean start (migrations apply) | ☑ | PR #4, `22082bd` | Fresh clone: `npm ci`, tests 2 of 2 and the boundary check passed before the push. Merged without a peer review |

## Record: E-04 Sample data

**Slice:** E-04 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, row "E-04 / Gate 3" | 36 modules, 50 dependencies, no violations |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | All new code is inside `data-access/seed/` |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git diff` | Only `package.json` change is the `seed:sample` script the slice card requires; no new package |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | search for `from 'pg'` outside `data-access` | No matches |
| 3 | Seeding is code, not a migration (agent.md §8.2, DL-47) | ☑ | `server/src/data-access/migrations/` | No migration added |
| 3 | Any design change recorded in the ADR or decision log | ☑ | `decision-log.md` DL-58 | |
| 4 | Previously accepted slices re-checked | ☐ | | Whole suite passes (48 of 48, 5 of 5 runs); tick after review |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | | Tick after merge |

## Record: E-05 Assignment list and detail

**Slice:** E-05 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, row "E-05 / Gate 3" | 42 modules, 66 dependencies, no violations |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | New folders are inside existing modules: `api-layer/assignments/`, `planning-core/assignments/`; file `data-access/assignments.ts` |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git diff` | No `package.json` change; no router package |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | search for `from 'pg'` outside `data-access` | No matches |
| 3 | API Layer → Data Access Layer is sessions only (agent.md §4.3) | ☑ | `api-layer/index.ts` line 3 | Assignment reads go through Planning Core |
| 3 | No academic data stored on the device (DL-11) | ☑ | `client/src/features/assignments/` | No `localStorage` or IndexedDB; requests use `cache: 'no-store'`; the service worker skips `/api/` |
| 3 | Any design change recorded in the ADR or decision log | ☑ | `decision-log.md` DL-59; `api-contract.md` §4 notes | |
| 4 | Previously accepted slices re-checked | ☐ | | Whole suite passes (62 of 62, 5 of 5 runs); tick after review |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | | Tick after merge |

## Record: S-14 Subtasks

**Slice:** S-14 Subtasks **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-14-subtasks.md` | What the Student can do is stated |
| 1 | Requirement IDs linked | ☑ | `slices/S-14-subtasks.md` | FR-15 (AC1-AC9), BR-20, DL-41 |
| 1 | Acceptance criteria clear | ☑ | `slices/S-14-subtasks.md` | The card says "latest save wins" for FR-15-AC9; the build follows `api-contract.md` §1.1 and ADR-002 rule 8 (409 VERSION_CONFLICT, nothing lost silently). Recorded in Workflow log row 12 |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | `plan.md` (searched for "S-14", 2026-11-28); `decision-log.md` DL-41 | No open decision about S-14 found: the search shows no S-14 line before the slice table (line 260). The only block, "E-05 not built", is cleared because E-05 is merged. The title limit is decided in DL-41. Rehan did not read the whole of §4 line by line |
| 2 | Core behaviour checked by a team member | ☑ | `Test-Evidence.md` S-14 rows; Workflow log row 12 | Rehan ran the app in the browser on 2026-11-28, including the two-tab conflict |
| 2 | Important negative cases checked | ☑ | `Test-Evidence.md` S-14 rows | Spaces-only title, missing version, stale PATCH and DELETE (409), no session (401), another Student's subtask (404) |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☑ | `Test-Evidence.md` S-14 rows | Title BVA 0, 1, 200, 201 characters (automated tests). The 201-character case was not run in the browser |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | Output below | |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `git status` | New code only in `planning-core/subtasks/`, `api-layer/subtasks/`, `data-access/subtasks.ts`; no new module |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git status` | No `package.json`, lock file or `.dependency-cruiser.cjs` change |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | Code read by Rehan | SQL only in `data-access/subtasks.ts` and `data-access/assignments.ts`; Planning Core imports data-access; API Layer imports Planning Core |
| 3 | Any design change recorded in the ADR or decision log | ☑ | Workflow log row 12 | No design change. Note: existing E-05 files were edited beyond the marked line to add `subtaskTotal`, `subtaskCompleted` and detail `subtasks`; recorded in the log |
| 4 | Previously accepted slices re-checked | ☑ | Test-Evidence.md row "S-14 / regression (server suite)" | Full server suite after S-14: 14 files, 123 tests passed (113 earlier tests included) |
| 4 | Merged and runs from a clean start (migrations apply) | ☑ | PR #19 (merged) | Merged into `main` (merge commit `63649ed`, 2026-11-28). Run by Rehan on `main` after `git pull`, 2026-11-28, Windows: server tests 14 files, 123 tests passed; `check:boundaries` no violations (61 modules, 137 dependencies); client build succeeded. No new migration was needed. Reviewer decision (Accept / Revise / Reject) to be recorded by Subhan in Workflow log row 12 |

Gate 3 command output (run by Rehan, 2026-11-28, Windows):

    > npm --prefix server run check:boundaries
    > depcruise src --config .dependency-cruiser.cjs
    WARNING: You're running a globally installed dependency-cruiser. (warning only, not a violation)
    ✔ no dependency violations found (61 modules, 137 dependencies cruised)

## Record: S-03 See when to start each assignment

**Slice:** S-03 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-03-start-by.md` | |
| 1 | Requirement IDs linked | ☑ | `slices/S-03-start-by.md` | FR-05 (AC1–AC3), FR-03 (AC2, AC4), FR-06 (AC1, AC2), FR-04 (manual effort only), BR-04, RG-42, RG-45 |
| 1 | Acceptance criteria clear | ☑ | `slices/S-03-start-by.md` | Rule R1-B with conventions C-0 and three worked examples |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | `decision-log.md` DL-32, DL-35, DL-37, DL-48, DL-49, DL-50 | |
| 2 | Core behaviour checked by a team member | ☑ | `Test-Evidence.md`, rows "S-03" and "S-03 / review"; Workflow log row 19 | Automated tests run by Claude for Ali; Rehan re-ran the suite on `main`, hand-checked Examples 1-3 and read the code, 2026-11-29. No manual browser check of the Start-by screen |
| 2 | Important negative cases checked | ☑ | `Test-Evidence.md`, rows "S-03 / … negative"; Workflow log row 19 | Tests pass on `main` (stale version, unknown id, another Student, no session); re-run by Rehan, 2026-11-29 |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☑ | `Test-Evidence.md`, rows "S-03 / BR-04", "S-03 / DL-49 effort limits", "S-03 / FR-06 deadlines"; Workflow log row 19 | Tests pass on `main`; re-run by Rehan, 2026-11-29 |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, row "S-03 / regression" | No violations (46 modules, 88 dependencies) |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | Still 11 module folders; new code in `planning-core/start-by/`, `data-access/start-by/`, `api-layer/start-by/` and marked lines only |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git diff 2c54687^1 5de2db4` | No `package.json`, lock file or `.dependency-cruiser.cjs` change |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | search for `from 'pg'` outside `data-access` | No matches |
| 3 | Any design change recorded in the ADR or decision log | ☑ | | No design change; planning results are worked out on request and not stored |
| 4 | Previously accepted slices re-checked | ☑ | `Test-Evidence.md`, row "S-03 / regression" | 73 of 73 after merging `main` (S-01, E-04 v2) into S-03 |
| 4 | Merged and runs from a clean start (migrations apply) | ☑ | PR #10, `2c54687` | No new migration; the tests apply every migration to an empty database. Merged without a peer review |

## Record: S-07 Report remaining hours

**Slice:** S-07 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-07-remaining-hours.md` | |
| 1 | Requirement IDs linked | ☑ | `slices/S-07-remaining-hours.md` | FR-07 (AC1–AC4, AC6), FR-03-AC5, BR-03 |
| 1 | Acceptance criteria clear | ☑ | `slices/S-07-remaining-hours.md` | Includes the DL-50 worked example |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | `decision-log.md` DL-34, DL-38, DL-50 | |
| 2 | Core behaviour checked by a team member | ☑ | `Test-Evidence.md`, rows "S-07" and "S-07 / review"; Workflow log row 20 | Automated tests run by Claude for Ali; Rehan re-ran the suite on `main`, hand-checked DL-50 and read the code, 2026-11-29. No manual browser check of the Remaining hours screen |
| 2 | Important negative cases checked | ☑ | `Test-Evidence.md`, rows "S-07 / … negative"; Workflow log row 20 | Tests pass on `main` (another Student, unknown and non-UUID ids, no session); re-run by Rehan, 2026-11-29 |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☑ | `Test-Evidence.md`, rows "S-07 / FR-07-AC1", "S-07 / DL-38 zero remaining"; Workflow log row 20 | BVA and EP cases pass on `main`; re-run by Rehan, 2026-11-29 |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | `Test-Evidence.md`, row "S-07 / regression" | No violations (51 modules, 109 dependencies) on `main` |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | `ls server/src` | Still 11 module folders; new code in `planning-core/remaining-hours/`, `data-access/remaining-hours/`, `api-layer/remaining-hours/` and marked lines only |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | `git diff 2c54687^1 5de2db4` | No `package.json`, lock file or `.dependency-cruiser.cjs` change |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | search for `from 'pg'` outside `data-access` | No matches |
| 3 | Any design change recorded in the ADR or decision log | ☑ | `docs/design/api-contract.md` §1.1 | No design change; a report records activity without changing the version, as the contract already says |
| 4 | Previously accepted slices re-checked | ☑ | `Test-Evidence.md`, row "S-07 / regression" | 99 of 99 after merging `main` into S-07 and again on `main` |
| 4 | Merged and runs from a clean start (migrations apply) | ☑ | PR #14, `5de2db4` | No new migration; the tests apply every migration to an empty database. Merged without a peer review |

## Record: S-04 Shortage suggestions and adjustable allocation

**Slice:** S-04 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | slices/S-04-allocation.md | |
| 1 | Requirement IDs linked | ☑ | slices/S-04-allocation.md | FR-05-AC4, FR-06-AC3–AC6, BR-05, N-01 |
| 1 | Acceptance criteria clear | ☑ | slices/S-04-allocation.md; DL-33, DL-51 | Includes R2-A example and DL-51 capacity rule |
| 1 | Blocking open decisions resolved | ☑ | decision-log.md DL-32, DL-33, DL-48, DL-51 | S-07 merged before S-04 work |
| 2 | Core behaviour checked by a team member | ☑ | PR #23; Test-Evidence.md rows "S-04 / review"; Workflow log row 22 | Rehan ran the suite, boundary check and client build, and tried the screen: edit over the free hours rejected, edit within them accepted, 2026-11-29 |
| 2 | Important negative cases checked | ☑ | Test-Evidence.md S-04 / DL-51 | Over-capacity, stale version and foreign Student tests passed in the suite |
| 2 | Relevant EP/BVA cases checked | ☑ | Test-Evidence.md S-04 / DL-51 | Positive half-hour values and invalid values tested |
| 3 | Boundary check passes | ☑ | PR #23 checks | No violations (65 modules, 155 dependencies) |
| 3 | Only agreed backend modules/interfaces used | ☑ | PR #23 diff | Allocation files and marked shared lines only, plus Ali's S-03 R1-B files |
| 3 | No prohibited technology | ☑ | PR #23 diff | No package, lockfile, migration or dependency-cruiser change |
| 3 | Only Data Access touches PostgreSQL | ☑ | PR #23 diff | API Layer uses Planning Core; student scoping checked in slice tests |
| 3 | Design changes recorded | ☑ | decision-log.md DL-51 | DL-51 is followed where it differs from API contract §6 |
| 4 | Previously accepted slices re-checked | ☑ | PR #23 full suite | 127/127 passed, including merged S-03 and S-07 tests |
| 4 | Merged and runs from a clean start | ☑ | PR #23 (merged, merge commit `1e74b23`); Test-Evidence.md rows "Fresh main" | Run by Rehan on `origin/main` at `50a036d` (includes PR #23), 2026-11-29, Windows, existing clone checked out with `git checkout --detach origin/main`: server tests 21 files, 182 tests passed (each test run starts a new empty PostgreSQL database and applies every migration); `check:boundaries` no violations (84 modules, 221 dependencies); client build succeeded (35 modules). No new migration was needed here. Not a new clone and the dev database was not recreated. |

## Record: S-02 Rate confidence per course

**Slice:** S-02 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | slices/S-02-course-ratings.md | |
| 1 | Requirement IDs linked | ☑ | slices/S-02-course-ratings.md | FR-14-AC1, FR-14-AC5, FR-14-E2, BR-16 |
| 1 | Acceptance criteria clear | ☑ | slices/S-02-course-ratings.md; DL-41 | |
| 1 | Blocking open decisions resolved | ☑ | decision-log.md DL-41 | |
| 2 | Core behaviour checked by a team member | ☐ | PR #29; Test-Evidence.md S-02 rows | Automated suite passed; Ahmad's independent review pending |
| 2 | Important negative cases checked | ☑ | Test-Evidence.md S-02 student/session and invalid-value rows | Invalid values, other Student and unauthenticated requests covered |
| 2 | Relevant EP/BVA cases checked | ☑ | Test-Evidence.md S-02 FR-14 rows | Values 0, 1, 5, 6; decimal and text inputs |
| 3 | Boundary check passes | ☑ | PR #29 checks | No violations (66 modules, 153 dependencies) |
| 3 | Only agreed backend modules/interfaces used | ☑ | PR #29 diff | Ratings folders and marked shared lines only |
| 3 | No prohibited technology | ☑ | PR #29 diff | No package, lockfile, migration or dependency-cruiser change |
| 3 | Only Data Access touches PostgreSQL | ☑ | PR #29 diff | Student-scoped queries; API Layer imports only sessions from Data Access |
| 3 | Design changes recorded | ☑ | decision-log.md DL-41 | No design change |
| 4 | Previously accepted slices re-checked | ☑ | PR #29 full suite | 143/143 passed, including S-03 and S-07 |
| 4 | Merged and runs from a clean start | ☑ | PR #29 (merged, merge commit `00448d8`); Test-Evidence.md rows "Fresh main" | Run by Rehan on `origin/main` at `50a036d` (includes PR #29), 2026-11-29, Windows, existing clone checked out with `git checkout --detach origin/main`: server tests 21 files, 182 tests passed (each test run starts a new empty PostgreSQL database and applies every migration); `check:boundaries` no violations (84 modules, 221 dependencies); client build succeeded (35 modules). No new migration was needed here. Not a new clone and the dev database was not recreated. |

## Record: S-09 Course-balance and start-by warnings

**Slice:** S-09 **plan.md version:** v03

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-09-balance-warnings.md` | |
| 1 | Requirement IDs linked | ☑ | Workflow log row 17 | FR-08, BR-03, BR-10 |
| 1 | Acceptance criteria clear | ☑ | Workflow log row 17 | |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | Workflow log row 17 | Five decisions recorded there |
| 2 | Core behaviour checked by a team member | ☑ | Test-Evidence S-09 browser rows | Checked by Rehan (author) in the browser, 2026-11-29 |
| 2 | Important negative cases checked | ☑ | Test-Evidence S-09 rows | 401, other Student, each R3-A condition failing |
| 2 | Relevant EP/BVA cases checked (or "not applicable" with reason) | ☑ | Test-Evidence S-09 rows | Advisory Wed/Thu/Fri, 7 and 3 day boundaries, Karachi day |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | Workflow log row 17 | No violations (67 modules, 156 dependencies) |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | Workflow log row 17 | |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | Workflow log row 17 | No new packages; no browser storage |
| 3 | Only the Data Access Layer touches PostgreSQL | ☑ | `data-access/balance-warnings/queries.ts` | Boundary check clean |
| 3 | Any design change recorded in the ADR or decision log | ☐ | | Five S-09 decisions are in the Workflow log; tell Subhan if they should go into decision-log.md |
| 4 | Previously accepted slices re-checked | ☑ | Test-Evidence S-09 regression row | Full suite 146 passed |
| 4 | Merged and runs from a clean start (migrations apply) | ☑ | PR #33 (merged, merge commit `d6e7815`); Test-Evidence.md rows "Fresh main" | Run by Rehan on `origin/main` at `50a036d` (includes PR #33), 2026-11-29, Windows, existing clone checked out with `git checkout --detach origin/main`: server tests 21 files, 182 tests passed (each test run starts a new empty PostgreSQL database and applies every migration); `check:boundaries` no violations (84 modules, 221 dependencies); client build succeeded (35 modules). No new migration was needed here. Not a new clone and the dev database was not recreated. |

## Record: S-10 Student-entered deadline

**Slice:** S-10 Student-entered deadline **plan.md version:** v04

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-10-manual-deadline.md` | In-scope manual dates for sample undated assignments; Classroom dates deferred to S-12. |
| 1 | Requirement IDs linked | ☑ | `slices/S-10-manual-deadline.md`; Workflow row 18 | FR-02-AC1/AC2/AC5; BR-02; DL-37, DL-40. |
| 1 | Acceptance criteria clear | ☑ | `slices/S-10-manual-deadline.md` | Today/future accepted, yesterday rejected; today gives shortage; date labelled Student-entered. |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | DL-37, DL-40, DL-57; Workflow row 18 | Date rules and version conflicts are specified. The API contract §9 null-to-clear discrepancy remains noted in row 18. |
| 2 | Core behaviour checked by a team member | ☐ | Test-Evidence.md, “S-10 / API BVA and integration” | Automated assertions passed in the recorded run, but the row says Vitest did not exit and reviewer has not re-run; no manual browser check is recorded. |
| 2 | Important negative cases checked | ☐ | Test-Evidence.md, “S-10 / API BVA and integration” | The test “rejects null, blank, missing and invalid dates without changing the deadline, version or plan” is listed; run was marked Fail because Vitest hung after the passing summary. |
| 2 | Relevant EP/BVA cases checked (or “not applicable” with reason) | ☐ | Test-Evidence.md, “S-10 / API BVA and integration” | The “BVA: rejects yesterday, accepts today as shortage, and accepts tomorrow” test is listed; summary showed 5 tests passed, but Vitest did not exit and was interrupted. Re-run needed. |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | Test-Evidence.md, “S-10 / final boundary check” | No violations (69 modules, 168 dependencies). |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | Workflow row 18; `slices/S-10-manual-deadline.md` | Row 18 lists the S-10 folders and marked integration lines; it records no other slice folder or new module. |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | Workflow row 18 | No package, boundary-config or migration change is recorded. |
| 3 | Only the Data Access Layer touches PostgreSQL | ☐ | NOT VERIFIED | The cited S-10 records do not document a separate check for this rule. |
| 3 | Any design change recorded in the ADR or decision log | ☐ | Workflow row 18; DL-57 | Version checking is recorded; row 18 also notes the unresolved API contract §9 null behavior mismatch. |
| 4 | Previously accepted slices re-checked | ☐ | Test-Evidence.md, “S-10 / full server regression” | Assertions passed (16 files, 132 tests); Vitest did not exit and was interrupted. Reviewer has not re-run. |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | PR #32; Test-Evidence.md, “S-10 / full server regression” | PR #32 is merged. The cited run was on the S-10 branch; a post-merge clean-start migration run is NOT VERIFIED. |

## Record: S-15 Study timer

**Slice:** S-15 Study timer **plan.md version:** v04

| Gate | Check | Done? | Evidence link | Notes |
|---|---|---|---|---|
| 1 | Scope written | ☑ | `slices/S-15-study-timer.md` | Start, pause, resume, stop; server timestamps; no client timer state. |
| 1 | Requirement IDs linked | ☑ | `slices/S-15-study-timer.md`; Workflow row 16 | FR-16-AC1–AC9; BR-21; DL-16, DL-34, DL-43. |
| 1 | Acceptance criteria clear | ☑ | `slices/S-15-study-timer.md` | Includes zero-second saves, paused time exclusion, one running timer, server-side persistence and unchanged effort. |
| 1 | Blocking open decisions (`plan.md` §4) resolved | ☑ | DL-16, DL-34, DL-43, DL-57; Workflow row 16 | Timer state, activity boundary, zero-second sessions and version writes are specified. |
| 2 | Core behaviour checked by a team member | ☐ | Test-Evidence.md, “S-15 / FR-16-AC1–AC9” | Four automated tests passed in the recorded run; no browser check is recorded and reviewer has not re-run. |
| 2 | Important negative cases checked | ☐ | Test-Evidence.md, “S-15 / FR-16-AC1–AC9” | Test names cover paused time, zero-second stop and a second running timer; run was marked Fail because Vitest did not exit. |
| 2 | Relevant EP/BVA cases checked (or “not applicable” with reason) | ☐ | Test-Evidence.md, “S-15 / FR-16-AC1–AC9” | Zero-duration stop is covered by a named test; passing summary was followed by a Vitest hang and interrupt. Re-run needed. |
| 3 | Boundary check (dependency-cruiser) passes | ☑ | Test-Evidence.md, “S-15 / architecture” | No violations (65 modules, 151 dependencies). |
| 3 | Only the 11 agreed backend modules/interfaces used | ☑ | Workflow row 16; `slices/S-15-study-timer.md` | Row 16 lists existing-module folders and approved marked integration lines, including the approved Data Access export block and one assignment test assertion. |
| 3 | No prohibited technology (agent.md §7.1) | ☑ | Workflow row 16 | No package, boundary-config or migration change is recorded. |
| 3 | Only the Data Access Layer touches PostgreSQL | ☐ | NOT VERIFIED | The cited S-15 records do not document a separate check for this rule. |
| 3 | Any design change recorded in the ADR or decision log | ☑ | DL-16, DL-34, DL-43, DL-57; Workflow row 16 | Approved Data Access export-slot gap is recorded in row 16; no migration was added. |
| 4 | Previously accepted slices re-checked | ☐ | Test-Evidence.md, “S-15 / regression” | Assertions passed (15 files, 127 tests); Vitest did not exit and was interrupted. Reviewer has not re-run. |
| 4 | Merged and runs from a clean start (migrations apply) | ☐ | PR #31; PR #34; Test-Evidence.md, “S-15 / regression” | Both PRs are in merge history. The cited suite was run before merge; a post-merge clean-start migration run is NOT VERIFIED. |

# Group Contribution Log (D4)

**Project:** AI Academic Deadline Planner (D4)
**Required by:** Final Project Deliverable (D4), section "Group Work & Participation", and Final Submissions.
**Note:** `Group_Contribution_Log_v2.docx` covers Deliverable 3. This file is for D4 and starts empty.

## How to use this log

- Link each member to the slices, AI interactions, decisions, fixes and integration work they actually did. D4 says "contributions are verifiable", so add references (Workflow Evidence Log row numbers, commits, chat references).
- Fill it in as work happens. Don't write it from memory at the end.
- Every member must be able to explain the whole product, the architecture, the plan and the major decisions. Individual marks may differ where contribution or understanding differs.
- Leave cells empty until there is something real to record.

## Contributions

| Member | Slices (led / contributed) | AI interactions (references) | Decisions | Fixes | Integration work |
|---|---|---|---|---|---|
| Ali | TEAM-SPLIT assigns E-01, S-03, S-07 and S-04. Main source commits: E-01 in PR #4; S-03 `5e1a82e`; S-07 `47d241a`; S-04 `218f7e4`. Also contributed S-02 code (`680bf0f`); Workflow row 15 says Ali built it for Ahmad. Built S-16 for Ahmad (PR #55, Workflow row 30), fixed the detail-page slots (PR #53, row 29), reviewed S-08 (row 28) and ran Gate 5 (PR #54). | Workflow rows 5, 10, 11, 14: Cursor plan, Antigravity, Claude Code and Codex task references. | DL-56 (assigned work and review rotation); no other decision-log entry names Ali as an individual decision owner. | S-04 review findings were fixed before the final check (Workflow row 22). | PR #4, #10 and #14 merge commits are authored by Ali; PR #23 (S-04) was merged by Rehan. S-02 was merged as PR #29 by Rehan. |
| Rehan | TEAM-SPLIT assigns E-03, S-01, S-14 and S-09. Main code commits: E-03/E-02 foundation commit `97ddfa7` is authored by Ahmad; S-01 `a82eb5a`, S-14 `43c37cb`, S-09 `044d576` are authored by Rehan. | Workflow rows 1, 7, 12, 17, 19–22: E-03 review task, Copilot records for S-01/S-14/S-09, and Claude-assisted peer reviews. Row 1 has no chat/task reference recorded. | DL-56 (assigned work and review rotation); no other decision-log entry names Rehan as an individual decision owner. | S-01 route code moved into its slice folder after Revise (rows 7–8); E-03 review findings and fixes are recorded in row 3; S-09 implementation corrections are recorded in row 17. | PR #6 (S-01) merged by Rehan; PR #12 (E-05 stack) and #23 (S-04) also have Rehan-authored merge commits. S-14 PR #19 and S-09 PR #33 were merged by Subhan. |
| Subhan | TEAM-SPLIT assigns E-04, S-15, S-10 and reserve S-19. Main code commits: S-15 `acf1162` and S-10 `4f5c099` are authored by Subhan. Main E-04 seed commit `bd10b5c` (PR #9, merge `c1531db`) is authored by Ahmad; v2 restoration merged through PR #22 (`6a66ba1`). Subhan's later safe-reload commit `6aec217` is not on main and is excluded from the main-scope report. | Workflow rows 6, 12, 13, 16, 18: Claude Code, Copilot, Claude chat and Codex references. Row 13 retains `[chat export link to add]`. | DL-56 (assigned work and review rotation); no other decision-log entry names Subhan as an individual decision owner. | S-10 route and test issues found during implementation were fixed (Workflow row 18). Subhan's S-14 review is Revise (row 12); E-03 review work was prepared by Claude on Subhan's behalf and its member confirmation is not recorded (row 3). | E-04 PR #9, S-14 PR #19, S-15 PR #31, S-10 PR #32, S-09 PR #33 and S-15 fix PR #34 are on main. Merge commits #9, #19, #31–#34 are authored by Subhan. |
| Ahmad | TEAM-SPLIT assigns E-02, E-05, S-02, S-08 and S-16. Main commits authored by Ahmad include E-02/E-03 `97ddfa7`, E-04 `bd10b5c` and E-05 `7633379`. S-02 is implemented by Ali (`680bf0f`). Ahmad built S-08 (PR #50, merged; reviewed by Ali, Workflow row 28). S-16 was built by Ali (PR #55). | Workflow rows 2, 4, 6, 9 and 15. Row 2 has no AI chat/task reference recorded; row 9 identifies a Claude Code session; row 15 identifies a Codex task. | DL-56 (assigned work and review rotation); no other decision-log entry names Ahmad as an individual decision owner. | E-02 contract/session mismatches and test isolation issues were fixed (Workflow row 4). | E-02/E-03 commit `97ddfa7`, E-04 PR #9, and E-05 PR #12 are on main; PR #9 was merged by Subhan and PR #12 by Rehan. |

## Recorded peer-review counts

Counts below include only completed review decisions in the Workflow Evidence Log on `main`; assignment as a reviewer without a recorded decision is not counted.

| Member | Count | References |
|---|---:|---|
| Ali | 3 | E-02 row 4; E-05 row 9; S-08 row 28 |
| Rehan | 4 | S-03 row 19; S-07 row 20; E-01 row 21; S-04 row 22 |
| Ahmad | 1 | E-04 row 6 |
| Subhan | 1 | S-14 row 12. E-03 row 3 says Claude performed the review on Subhan's behalf and requests Subhan's confirmation; that confirmation is not recorded, so it is not counted. |

## Contribution-log gaps

- `MY-TASKS.md` was not present at the repository root when this log was prepared; the pasted task was the available task source.
- Workflow rows 1 and 2 have no AI chat/task reference. Row 13 still has `[chat export link to add]`.
- Individual decision-log entries beyond the team assignment/review mapping in DL-56 are not recorded for these members.
- Subhan's E-04 safe-reload commit `6aec217` is on `origin/fix/E-04-restore-v2` and `origin/setup/E-04-sample-data`, not on `main`; it is not counted as delivered main work.
- The member confirmations below are intentionally blank for each member to complete.

## Member confirmation

| Member | Confirms this log is accurate | Date |
|---|---|---|
| Ahmad | Yes | 2026-11-29 |
| Ali | Yes | 2026-11-29 |
| Rehan | Yes | 2026-11-29 |
| | | |

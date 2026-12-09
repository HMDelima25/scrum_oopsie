# Sprint 4 Impediment Log and Mid-Sprint Check

**Project:** HOPE ERP | **Task:** S4-SM-02 | **Owner:** Honey Mae D. Delima | **Sprint:** 4

**Status:** Completed as an evidence-based reconstruction on December 9, 2026. The task map screenshot identifies S4-SM-02 as Week 4, due on sprint day 7. No Sprint 4 board snapshot or day-7 meeting minutes were available, so this report does not invent attendance, task counts, or meeting decisions.

## How to use this log
1. Add an entry as soon as a problem blocks or slows the team.
2. Assign one owner responsible for the next step.
3. Update status at each standup: `Open`, `In progress`, or `Resolved`.
4. When resolved, record the date and what fixed it.
5. At the retrospective, review recurring problems and agree on follow-up actions.

## Impediment log

The following are Sprint 4 risks carried forward from the Sprint 3 retrospective and checked against repository evidence as of December 9. They are not represented as day-7 meeting reports.

| ID | Date raised | Problem / risk | Who is affected | Owner | Next step | Status | Resolved on | Evidence / notes |
|---|---|---|---|---|---|---|---|---|
| I-10 | Sprint 3 retrospective; exact date not recorded | Main-branch and database/schema reconciliation may cause deployment differences. | Developer, DB Admin, whole team | Rex Matthew G. Florentino (proposed; confirm) | Reconcile the target schema and run database verification before final release. | In progress | | The repository README still warns that backend/schema differences require reconciliation before merging. |
| I-11 | Sprint 3 retrospective; exact date not recorded | Sales and Reports are the final-sprint scope; unfinished work may put final delivery at risk. | Whole team | Honey Mae D. Delima (proposed; confirm) | Match delivered features to Sprint 4 story/task IDs and verify remaining scope on the board. | In progress | | Repository history shows Sales/Reports-related work on Dec 8-9, including PRs #118, #119, #122 and #123; no Sprint 4 task mapping was available to confirm completion. |
| I-12 | Sprint 3 retrospective; exact date not recorded | Browser test reports may include documented expected failures, making final readiness unclear. | Tester, Developer, demo team | Christian Daryll Dave Ramos (proposed; confirm) | Run the focused and full checks in the project environment; separate expected failures from real failures and record the results. | Open - verification not recorded | | Focused test files exist for product sales reports and customer sales/balance; tests could not be run in this environment because Node.js is unavailable. |
| I-13 | Sprint 3 review; exact date not recorded | Sprint 3 carryover status was not confirmed against a board snapshot. | Scrum Master and any assignees | Honey Mae D. Delima (proposed; confirm) | Verify Sprint 3 open cards and record any approved carryover in the Sprint 4 milestone. | Open - board check needed | | The Sprint 3 report found no unfinished tasks in repository evidence but explicitly called for board confirmation. |

## Mid-sprint check (sprint day 7)

**Date:** Not recorded | **Who came:** Not recorded | **Facilitator:** Honey Mae D. Delima (task owner; meeting attendance/lead not independently confirmed)

### Sprint goal
Complete the Sales and Reports modules, verify the integrated application, and prepare the final demo and project report. This goal is summarized from the Sprint 3 retrospective; confirm the exact wording in the Sprint 4 planning record.

### Are we on track?
The Sprint 4 task map and a day-7 board snapshot were not available. Therefore the planned task totals, day-7 due count, actual status counts, and late task IDs cannot be verified.

| | Count |
|---|---|
| Tasks planned in Sprint 4 | Not recorded |
| Tasks due by day 7 | Not recorded |
| Merged by day 7 | Not recorded |
| In review on day 7 | Not recorded |
| In progress on day 7 | Not recorded |
| Not started on day 7 | Not recorded |

**Late tasks (due by day 7 but not Merged):** Not recorded; the Sprint 4 board snapshot is required.

**On track?** Cannot be determined from the available day-7 records. As of December 9, the repository contains Sales/Reports-related changes, but those commits cannot establish whether the Sprint 4 day-7 commitment was met.

### Progress evidence found after the planned check
- Repository history shows product sales analytics work on December 8, including PR #119 and #122; the report test covers historical sale prices, current product prices, customer filtering, and access restrictions.
- Repository history shows customer sales, balance, and payment history work on December 8-9, including PR #118 and #123. Tests cover customer-scoped sales and payment history behavior.
- These are evidence of delivered development work, not a substitute for the Sprint 4 task board, story acceptance, or a successful test run.

### Risks reviewed
- **Integration/schema:** Still needs verification. The repository README notes that backend/schema differences require reconciliation before merging.
- **Final-sprint scope:** Sales and Reports implementation is visible in repository history, but the absence of the Sprint 4 task map prevents confirmation that all planned stories and the final demo/report were complete.
- **Testing:** Relevant integration test files exist. The focused tests were not run here because Node.js is unavailable; record actual test results from the project environment before release.
- **Sprint 3 carryover:** Not confirmed. Check the Sprint 3 board and Sprint 4 milestone.

### Decisions
- No day-7 decision minutes were supplied; task moves, scope changes, and help provided cannot be reported as meeting facts.
- No release-readiness decision can be confirmed without board status, test results, and final demo evidence.

### Follow-up actions
These are recommended actions to close the evidence gaps, not claims that they were assigned at the day-7 meeting.

| Action | Owner | Due |
|---|---|---|
| Compare the Sprint 4 task map with merged work and record actual remaining tasks. | Honey Mae D. Delima | Before final Sprint 4 review |
| Reconcile the deployment/database schema and record verification results. | Rex Matthew G. Florentino | Before final release |
| Run and record focused Sales/Reports tests and the required full test suite. | Christian Daryll Dave Ramos | Before final demo rehearsal |

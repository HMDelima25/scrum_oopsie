# Sprint 3 Impediment Log and Mid-Sprint Check

**Project:** HOPE ERP | **Task:** S3-SM-03 | **Owner:** Honey Mae D. Delima | **Sprint:** 3

> Reconstructed from the Sprint 2 log, Sprint 3 report, and repository evidence. The supplied records do not contain contemporaneous Sprint 3 daily updates, exact dates raised/resolved, or a day-5 board snapshot; those gaps are identified below.

## How to use this log
1. Add a new row as soon as someone reports a problem. Use the next number.
2. Give it **one owner** who is responsible for the next step.
3. At every daily standup, update the **Status**: `Open`, `In progress` or `Resolved`.
4. When it is fixed, write the date and what fixed it.
5. At the retrospective, read the whole log. Problems that come back again and again show what to fix in our way of working.

## Impediment log

| ID | Date raised | Problem | Who is affected | Owner | Next step | Status | Resolved on | Notes |
|---|---|---|---|---|---|---|---|---|
| I-02 | Sprint 2; exact date not recorded | PRs waited more than two days for review. | Whole team | Honey Mae D. Delima | Check PRs daily and escalate reviews that exceed one working day. | Open - last Sprint 2 log said In progress | Not recorded | Carried forward as a recurring process risk; Sprint 1 follow-up also said review timeliness was only partly met. |
| I-04 | Sprint 2; exact date not recorded | The “Deploy Database Migrations” check reportedly failed on pushes to `main`. | People merging database changes | Rex Matthew G. Florentino | Inspect the check details and document whether it is fixed, disabled, or not applicable to the current workflow. | Open - last Sprint 2 log said In progress | Not recorded | Carry forward until the check outcome is documented; no resolution entry was found. |
| I-05 | Sprint 2; exact date not recorded | Product price-history rules were still open in the Sprint 2 log. | Developer and Tester | Honey Mae D. Delima | Confirm the Sprint 2 decision record; this is not a Sprint 3 task unless the team says otherwise. | Open - resolution unverified | Not recorded | Sprint 2 review says 30/30 tasks done and none unfinished, but does not state the exact rule or closure date. |
| I-06 | Sprint 2; exact date not recorded | Employee/customer list work was blocked while a database view was awaiting merge. | Developer and DB Admin | Rex Matthew G. Florentino | Confirm the dependency was cleared in the Sprint 2 board/PR history. | Resolved - date not recorded | Not recorded | Sprint 2 review reports 30/30 tasks merged, which indicates the blocked work was completed. |
| I-07 | Not recorded | Some legacy jobs have no explicit department, or current staff assignments do not identify a single department. | DB Admin and Developer | Rex Matthew G. Florentino | Preserve legacy links; require an explicit department for new jobs and review ambiguous legacy rows as needed. | Resolved in implementation | Not recorded | Reconstructed from HR department/job implementation and tests; exact report date not available. |
| I-08 | Not recorded | Stale employee updates or confirmations could overwrite a newer record version. | Developer and HR users | Felijun Jomero | Require the current record version and return a conflict when it is stale. | Resolved in implementation | Not recorded | Reconstructed from employee lifecycle workflow and integration tests; exact report date not available. |
| I-09 | Not recorded | Separating an employee must not erase job history or historical sales. | HR users and Sales/Reports work | Felijun Jomero | Archive the employee, preserve history, and verify that new records cannot use an inactive employee. | Resolved in implementation | Not recorded | Reconstructed from lifecycle implementation and tests; exact report date not available. |

---

# Mid-sprint check (sprint day 5)

**Date:** Not recorded in the supplied meeting notes | **Who came:** Attendance not recorded

## Sprint goal
Deliver a working Human Resources module for departments, jobs, employees, job history, employee profiles, and HR rights.

## Are we on track?
About **16 of the 30 tasks** are due by day 5. A day-5 board snapshot was not present in the supplied records, so actual status counts cannot be verified.

| | Count |
|---|---|
| Tasks due by day 5 | 16 |
| Merged | Not recorded |
| In review | Not recorded |
| In progress | Not recorded |
| Not started | Not recorded |

**Late tasks (due by day 5 but not Merged):** Not recorded; verify against the Sprint 3 board/task list.

**On track?** Cannot be verified from the available records. The task plan scheduled 16 tasks by day 5, but no contemporaneous status snapshot or Sprint 3 milestone/task issue list was found.

## Risks
- Day 9 has 5 tasks and the review is on day 10. No recorded decision says whether work was moved earlier; monitor the five day-9 tasks and raise slippage at standup.
- HR rights are standardized in the code catalogue, including `hr.jhView` (“View Job History”). The date-before-hire, duplicate-effective-date, and first-entry deletion rules are not confirmed by the available meeting record; verify these against database constraints and acceptance criteria.
- Sprint 2 review records 30/30 tasks done and zero unfinished, so no task carryover is identified. Its impediment log still listed review delays and a failing migration check without resolution dates; confirm both.
- The Sprint 3 workbook describes linking accounts to employees by `empno`, but the current schema evidence does not show that link. Confirm whether this is required or explicitly deferred.

## Decisions
- No day-5 decision minutes were supplied; specific task moves, splits, or help given cannot be reported as meeting facts.
- The Sprint 3 implementation preserves job history and sales when an employee is archived, uses a current record version to reject stale firing requests, and excludes future assignments from the current employee directory until effective.

## Actions from this check
No contemporaneous action list was found. The following are recommended follow-ups from the documented gaps, not confirmed as decisions made at the day-5 meeting.

| Action | Owner | Due |
|---|---|---|
| Confirm day-5 task status and late task IDs from the Sprint 3 board/workbook. | Honey Mae D. Delima | Before finalizing Sprint 3 records |
| Confirm job-history date rules and the employee/account link with the instructor and DB Admin. | Honey Mae D. Delima | Before treating the acceptance criteria as settled |
| Record whether the migration check and PR review-delay impediments were resolved. | Rex Matthew G. Florentino / Honey Mae D. Delima | At the next team check-in |

# Sprint 3 Planning Notes

**Project:** HOPE ERP | **Sprint:** 3 (Weeks 5 and 6) | **Task:** S3-SM-01 | **Version:** 1.0 (completed from available project records)

> Meeting-specific details not present in the supplied records are marked for confirmation. Decisions below are drawn from the implementation where noted; they are not claimed as verbatim meeting minutes.

## 1. Meeting details
- **Date and time:** Not recorded in the supplied planning or meeting records | **Length:** Planned for about 60 minutes; actual length not recorded
- **Who came:** Attendance not recorded. Project team roster: Honey Mae D. Delima, Felijun Jomero, Rex Matthew G. Florentino, Christian Daryll Dave Ramos, and Natalia Gabrille A. Ortiz.
- **Who ran the meeting:** Honey Mae D. Delima (Scrum Master; confirm against meeting notes)

## 2. Sprint goal (one sentence)
**Goal reflected by the Sprint 3 report and delivered scope:**

> Deliver a working Human Resources module for departments, jobs, employees, job history, employee profiles, and HR rights.

## 3. What is in this sprint
Sprint 3 builds the **Human Resources** module. The stories are in `HOPE_Sprint3_User_Stories.xlsx`.

| Story | Title |
|---|---|
| US-17 | Manage departments |
| US-18 | Manage jobs |
| US-19 | Find employees |
| US-20 | Add and edit an employee |
| US-21 | Delete and restore an employee |
| US-22 | Manage job history |
| US-23 | See an employee profile with a job timeline |
| US-24 | Protect salary and human resources actions with rights |

There are **30 tasks** (one pull request each): 8 Developer, 6 DB Admin, 6 Tester, 5 UI/UX Designer, and 5 Scrum Master.

## 3b. Work from Sprint 2 that is not finished
The Sprint 2 review report records **30 tasks done and 0 not finished**, so no Sprint 2 story/task carryover is identified. The Sprint 2 impediment log lists process/database issues; see the Sprint 3 impediment log for follow-up because their final resolution was not recorded there.

| Task or story | What is left | First idea (keep / move / drop) |
|---|---|---|
| None identified | Sprint 2 review records 30/30 merged and no unfinished tasks. Confirm against the Sprint 2 board. | No task carryover; continue tracking any unresolved process impediments separately. |

## 4. How the work is spread over the sprint
Number of tasks due each sprint day (from the task plan):

| Day | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Tasks due | 1 | 3 | 4 | 3 | 5 | 2 | 3 | 3 | 5 | 1 |

Things to watch:
- **Day 9 has 5 tasks** and the review is on day 10. There is almost no spare time.
- **16 tasks are due by day 5.** At the mid-sprint check, about 16 tasks should be merged.
- The Developer has 8 tasks, about one per day. A delay in one task pushes the next one.
- The regression test (S3-TST-05) checks Sprints 1 and 2 again. It depends on those sprints being complete.
- Sprint 4 (Sales and Reports) needs employee and job-history data from this sprint. Incorrect or incomplete data could affect that work.

## 5. Open questions to settle today
Implementation evidence helps answer some of these, but the original planning decisions were not recorded. Confirm the items marked unresolved with the team/instructor.

| # | Question (short) | Decision / current evidence | Who decides |
|---|---|---|---|
| Q1 | Exact names of Human Resources rights (especially View Job History) | The application rights catalogue uses `hr.view`, `hr.deptAdd/Edit/Delete`, `hr.jobAdd/Edit/Delete`, `hr.empAdd/Edit/Delete`, and `hr.jhView/jhAdd/jhEdit/jhDelete`. `hr.jhView` is labelled “View Job History” and gates job-history/salary visibility. | Developer + DB Admin |
| Q2 | Job-history date rules: future dates, before hire date, duplicate effective date, and deleting the first entry | Current employee directory excludes future-effective assignments from the current job display. The documented records do not establish the team's rule for dates before hire, duplicate same-day entries, or deleting the first entry; confirm against acceptance criteria and database enforcement before treating this as settled. | Scrum Master / instructor |
| Q3 | What happens to job history and the user account when an employee is separated? | The implemented fire/archive workflow sets separation to the current Philippine date, archives the employee, and preserves job history and sales. A linked employee-user account workflow is not evidenced in the current schema; confirm whether account blocking/linking is in scope. | DB Admin + instructor |
| Q4 | How is a user account linked to an employee (`empno`)? | The story/workbook proposed a link, but the current schema and tests do not evidence an `app_user.empno` relationship. Treat this as unconfirmed/not implemented unless the planning decision or separate account design says otherwise. | Developer + DB Admin |
| Q5 | Which Sprint 2 tasks are carried over? | None identified: the Sprint 2 review report says 30/30 tasks merged and 0 unfinished. Confirm on the board. | Scrum Master |

## 6. Who does which tasks
Role assignments below follow the project team roster and task mapping; individual acceptance/concerns were not recorded in the supplied Sprint 3 notes.

| Person (GitHub name) | Role | Tasks they accept | Worries (too many? too hard?) |
|---|---|---|---|
| Felijun Jomero (`feljunjomero`) | Developer | S3-DEV-01 to S3-DEV-08 | Not recorded; confirm with the developer |
| Rex Matthew G. Florentino (`rmflorentino-45th`) | DB Admin | S3-DBA-01 to S3-DBA-06 | Not recorded; confirm with the DB Admin |
| Christian Daryll Dave Ramos (`RamosCDD18`) | Tester | S3-TST-01 to S3-TST-06 | Not recorded; confirm with the tester |
| Natalia Gabrille A. Ortiz (`riellealia`) | UI/UX Designer | S3-UIX-01 to S3-UIX-05 | Not recorded; confirm with the designer |
| Honey Mae D. Delima (`HMDelima25`) | Scrum Master | S3-SM-01 to S3-SM-05 | Not recorded; confirm with the Scrum Master |

The team chooses and agrees. The Scrum Master does not give orders.

## 7. Board checklist (do before the sprint starts)
Current repository/GitHub records do not show a Sprint 3 milestone or Sprint 3 task issues, so these board items cannot be marked complete from available evidence:
1. [ ] Create the **Sprint 3** milestone with the last day of Week 6 as the due date.
2. [ ] Create one issue for each of the 30 tasks.
3. [ ] Add US-17 to US-24 as options in the project Story field.
4. [ ] Put Sprint 3 cards in **Ready** and assign each card.
5. [x] No unfinished Sprint 2 tasks are listed in the Sprint 2 review report; verify this against the board.
6. [ ] Close the Sprint 2 milestone once empty.

## 8. Agreements for this sprint
- Follow the written working agreement: one task per issue/branch/PR, no direct commits to `main`, and at least one teammate approval on each PR before merging.
- Review PRs within one working day where possible; raise review delays at standup. The Sprint 2 impediment log shows review delays as a recurring risk.
- Keep work in progress to one or two tasks per person, update the board before standup, and raise blockers early.
- Follow the Definition of Done: acceptance criteria and relevant tests pass, server-side permissions are checked, and work is reviewed before merge.
- Confirm any changes to these agreements with the team; no Sprint 3-specific agreement change is recorded.

## 9. Notes
- The workbook task mapping specifies 30 tasks and due days, but its assignment/status cells are not a completed Sprint 3 progress record.
- Confirm the job-history date rules and employee/account link before relying on them as accepted Sprint 3 decisions.
- Schedule buffer/review earlier than day 10 if day-9 work is at risk; the recorded task plan clusters five tasks on day 9.

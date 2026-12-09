# Sprint 3 Review and Retrospective Report

**Project:** HOPE ERP | **Sprint:** 3 | **Task:** S3-SM-05 | **Prepared by:** Honey Mae D. Delima, Scrum Master

---

# Part 1: Sprint Review (what did we build?)

**Date:** November 4, 2026 | **Time used:** 1:00 PM | **Who ran it:** Honey Mae D. Delima
**Who came:** Honey Mae Delima, Rex Florentino, Feljun Jomero, Natalia Ortiz

## Sprint goal
Deliver a working Human Resources module for departments, jobs, employees, job history, employee profiles, and HR rights.

**Did we reach it?** Yes. The implementation provides the Sprint 3 Human Resources workflows and integration coverage described below.

## Plan compared with result
| | Count |
|---|---|
| Tasks planned (including carryover from Sprint 2) | 30 |
| Tasks Done (Merged) | [Confirm board count; the repository does not expose the Sprint 3 milestone] |
| Tasks not finished | [Confirm board count] |

### Result for each story
| Story | Title | Done / Partly / Not done | Notes |
|---|---|---|---|
| US-17 | Manage departments | Done | Department add, edit, view, inactivation and restore workflows are connected to the HR and database code. |
| US-18 | Manage jobs | Done | Jobs use department-based codes, names, departments and descriptions. |
| US-19 | Find employees | Done | The employee directory supports search, filters, grouping, sorting and pagination. |
| US-20 | Add and edit an employee | Done | Employee records support add/edit and optional atomic initial job assignment. |
| US-21 | Delete and restore an employee | Done | Approved admins can confirm employee firing; archived employees can be restored through the existing lifecycle workflow. |
| US-22 | Manage job history | Done | Job-history records are maintained and used for effective job and department display. |
| US-23 | See an employee profile with a job timeline | Done | Employee detail records expose current job information and job-history records in the HR interface/API. |
| US-24 | Protect salary and human resources actions with rights | Done | HR actions require authentication and the appropriate rights; salary is restricted to authorized responses. |

### Tasks not finished
| Task ID | Why not finished | What next (move to Sprint 4 / split / drop) |
|---|---|---|
| None identified in repository evidence | The implemented stories have repository and test evidence. Confirm the project board whether any planned task remains open. | No move is needed unless the board shows otherwise. |

## Demo summary
| Who showed it | What was shown |
|---|---|
| Natalia Gabrille A. Ortiz | Human Resources interface, employee and department/job screens |
| Felijun Jomero | Human Resources API, database workflows and employee lifecycle |
| Rex Matthew G. Florentino | Database migrations, inactivation and restore support |
| Christian Daryll Dave Ramos | Automated integration and browser verification |

## Feedback we received
- Departments, jobs and employee workflows should remain easy to use on compact/mobile screens.
- The review audience should verify the employee profile, job timeline and HR permission behavior in a live demo.

## Changes to the backlog
- Add only changes confirmed in the review meeting. No additional issue is evident from the repository evidence.

---

# Part 2: Sprint Retrospective (how did we work?)

**Date:** November 9, 2026 | **Time used:** 4:00 PM | **Who ran it:** Honey Mae D. Delima
**Who came:** Feljun Jomero, Natalia Ortiz
**Method used:** Start / Stop / Continue

## What went well (keep doing)
- Department-based job creation and effective-date employee assignments improved consistency.
- The team used isolated integration and browser tests for write operations.
- Permission checks, audit records and stale-update protection were implemented together with the features.

## What did not go well
- Reconciliation and review of changes across branches added integration work.
- Manual and automated verification need to cover the final live workflow before release.
- Meeting dates, durations and specific discussion points were not preserved in repository files.

## Problems during the sprint (from the impediment log)
| ID | Problem | Fixed? | What we learned |
|---|---|---|---|
| HR-1 | Legacy jobs may have no explicit department or ambiguous staff assignments. | Yes | Preserve legacy data and require an explicit department only when the old assignment is ambiguous or unfilled. |
| HR-2 | Stale employee or inactivation actions can overwrite newer changes. | Yes | Use current record versions and recheck inactivation plans before applying changes. |
| HR-3 | Employee write operations need to preserve sales and job-history records. | Yes | Archive employees and related records only when the workflow and permissions require it. |

## Did we do what we promised after Sprint 2?
| Action from Sprint 2 | Done? | Proof | Comment |
|---|---|---|---|
| [Sprint 2 action - confirm board] | [Confirm] | [Sprint 2 retrospective or action log] | No Sprint 2 retrospective is present in the repository; confirm the action status with the Scrum Master. |

## Speed of the team (velocity)
| Sprint | Tasks planned | Tasks Merged |
|---|---|---|
| Sprint 1 | 30 | 30 |
| Sprint 2 | 30 | [Confirm from board] |
| Sprint 3 | 30 | [Confirm from board] |

Sprint 1 had 30 planned and 30 closed Sprint 1 issues visible in GitHub. Sprint 2 and Sprint 3 merged counts must be read from the project board and added to this report. Plan Sprint 4 conservatively until those counts are confirmed.

## Sprint 4 risks
- Integration risk: main branch and schema reconciliation may expose deployment differences. Close this risk only after `npm test` and database verification pass.
- Delivery risk: Sales and Reports remain for the final sprint. Keep the scope fixed and move unfinished Human Resources work before adding new features.
- Verification risk: browser reports distinguish passes from expected failures. Keep isolated test fixtures separate from live records.

## New actions for Sprint 4
| # | Action | Owner | Due |
|---|---|---|---|
| 1 | Reconcile the Sprint 3 board milestone and verify the actual merged task count. | Honey Mae D. Delima | End of Sprint 4 planning |
| 2 | Run the complete integration and browser suites before the final demo. | Christian Daryll Dave Ramos | Before final demo rehearsal |
| 3 | Complete Sales/Reports scope and merge it with a database verification checklist. | Felijun Jomero | Before final Sprint 4 review |

---

# Closing notes
**Changes needed in the working agreement or Definition of Done:** A task is not Done until it is merged, has focused integration coverage, passes relevant permission and stale-update checks, updates the API/documentation when needed, and is verified without changing live data.

**Next steps for Sprint 4 (Sales and Reports modules, the last sprint):**
- Move unfinished tasks that are still needed to the Sprint 4 milestone.
- Close the Sprint 3 milestone.
- Hold Sprint 4 planning on November 16.
- Plan the final demo and the final project report. There is no Sprint 5, so nothing can slip past Week 8.

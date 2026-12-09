# HOPE ERP — Final Sprint Review, Retrospective, and Project Report

**Project:** HOPE ERP | **Sprint:** 4 (final sprint) | **Task:** S4-SM-05 | **Prepared by:** Honey Mae D. Delima, Scrum Master

**Report status:** Evidence-based draft prepared December 9, 2026. GitHub Actions evidence is included. Final meeting attendance, Product Owner/instructor acceptance, Sprint 4 board counts, peer feedback, and live release verification were not available and are not represented as completed.

---

# Part 1: Final Sprint Review

## Meeting record
- **Date / time / duration:** Not recorded
- **Facilitator:** Not recorded
- **Attendees:** Not recorded
- **Product Owner / instructor present:** Not recorded
- **Build or commit demonstrated:** Not recorded

## Sprint goal
**Goal summarized from the Sprint 3 retrospective:** Complete the Sales and Reports modules and prepare the final demo and project report. The exact Sprint 4 planning wording was not available.

**Was the goal met?** Cannot be determined from the available Sprint 4 board and meeting records. Sales/Reports-related code is present in repository history, but task completion, acceptance, and final release have not been independently verified here.

## Scope and implementation evidence
The repository describes HOPE ERP as a school ERP with customer, product, Human Resources, sales, payments, reports, and account-access features. Sales/Reports-related evidence includes:

- The administrator Product Sales report supports product search and customer/company filtering. It shows recorded sales value using the effective product price on the sale date, separately from the current product price.
- Customer portal sales history includes transaction details, balance, and payment history, scoped to the signed-in customer.
- Recent repository history includes product sales analytics/search and customer sales/balance/payment history work (PRs #118, #119, #122, and #123, dated December 8–9, 2026).
- Existing test files cover product sales report calculations and access, customer sales history, customer balances, and browser display of the Product Sales report.
- GitHub Actions run 48310634338 on main commit `ad8eab5` passed `npm ci`, `npm test`, and `npm run test:browser` on December 9, 2026. Earlier PR checks #118 and #119 failed at the browser-test step; later PR checks #122/#123 and the later main run passed.

These are implementation and test-source observations; they do not prove every Sprint 4 acceptance criterion passed or that the final deployment was verified.

## Plan compared with result

| Measure | Planned | Result |
|---|---:|---|
| Sprint 4 tasks | Not available | Not verifiable without the Sprint 4 task map/board |
| Tasks merged | Not available | Repository contains the Sales/Reports changes noted above; no Sprint 4 task-to-PR reconciliation was available |
| Tasks unfinished / carried forward | Not available | Not verifiable; confirm the Sprint 4 board |
| Sprint goal accepted | N/A | Product Owner/instructor decision not recorded |

## Demo summary
- **Planned demo:** Administrator product sales report, customer-scoped sales and payment history, access controls, and final release/test evidence.
- **What was actually shown and by whom:** Not recorded.
- **Audience feedback:** Not recorded.
- **Release decision:** Not recorded.

Refer to `sprint4-release-checklist-demo-script.md` for the prepared checklist and demo flow.

## Backlog / follow-up
- Reconcile the Sprint 4 task map with merged PRs and record any open tasks before closing the milestone.
- Carry forward only tasks approved by the Product Owner/instructor; there is no Sprint 5.
- Record any new issues raised during the final demo in the project issue tracker.

---

# Part 2: Final Sprint Retrospective

## Meeting record
- **Date / time / duration:** Not recorded
- **Facilitator:** Not recorded
- **Attendees:** Not recorded
- **Method:** Not recorded

## What went well — evidence-based observations
- The project has an integrated frontend, Express backend, database migrations, and automated test structure.
- Sales/Reports-related work was delivered incrementally, including an administrator product sales report and customer-specific sales/payment history.
- The product report distinguishes historical sale-time prices from current prices, reducing ambiguity in historical totals.
- The customer sales tests cover account scoping and unauthorized access cases.

## What could improve
- The final Sprint 4 task board and day-7 status were not included with the available materials, making velocity and remaining-work reporting difficult.
- Final acceptance, deployment verification, and test execution results need to be recorded alongside the release evidence.
- The repository README warns that backend/schema differences require reconciliation before merging; keep that as a release gate until verified.

These are process observations from available evidence, not statements attributed to a Sprint 4 meeting participant.

## Final sprint risks and impediments

| Risk / issue | Current evidence | Recommended next step |
|---|---|---|
| Database/schema and deployment reconciliation | README says differences need reconciliation; no final live verification was supplied. | DB Admin records target schema and health/verification evidence before release. |
| Sprint 4 completion and carryover | Sprint 4 task map and final board snapshot were not available. | Scrum Master reconciles tasks, PRs, and milestone status. |
| Test/release confidence | Latest main CI run 48310634338 passed the integration and browser commands; local tests and live release checks were not run here. | Tester reviews the CI artifact and records any expected failures or remaining release blockers. |
| Peer feedback | No evaluation responses were supplied. | Collect the team’s final evaluations using the separate tracker/form. |
| Final acceptance | Review/demo minutes and acceptance decision were not supplied. | Record Product Owner/instructor feedback and release decision. |

## Final improvement actions

| # | Action | Owner | Due |
|---|---|---|---|
| 1 | Reconcile the Sprint 4 milestone, task statuses, and merged PRs; record unfinished work. | Honey Mae D. Delima | Before closing the final milestone |
| 2 | Run the full integration and browser checks, verify the intended database/deployment, and save evidence. | Christian Daryll Dave Ramos and Rex Matthew G. Florentino | Before final release/demo |
| 3 | Collect peer evaluations and record only the receipt/completion status in the private tracker. | Honey Mae D. Delima | Before submitting the final project report |

---

# Part 3: Project Report

## Project overview
HOPE ERP is a school enterprise resource planning application built with a browser frontend, Express backend, Supabase/PostgreSQL data layer, database migrations, and automated tests. The documented feature areas include account access, customers, products and price history, Human Resources, sales, payments, and reports.

## Team and roles

| Team member | Role |
|---|---|
| Honey Mae D. Delima | Scrum Master |
| Felijun Jomero | Backend Developer |
| Rex Matthew G. Florentino | DevSecOps / Database Admin |
| Christian Daryll Dave Ramos | Test Engineer |
| Natalia Gabrille A. Ortiz | UI/UX Developer |

## Sprint-level outcome summary

| Sprint | Planned work | Evidence available |
|---|---|---|
| Sprint 1 | Access control, user management, rights, and main page | Sprint 1 review report records 30 planned and 30 merged. |
| Sprint 2 | Customer and Product modules | Sprint 2 review report records 30 planned, 30 merged, and no unfinished tasks. |
| Sprint 3 | Human Resources: departments, jobs, employees, job history, profiles, and rights | Sprint 3 review report marks US-17 through US-24 Done; its task/velocity counts still require board confirmation. |
| Sprint 4 | Sales and Reports; final demo and project report | Sales/Reports-related changes exist in repository history, but final task counts, acceptance, and release status are not recorded. |

## Quality and verification

The project provides:
- Integration tests run by `npm test`.
- Browser tests run by `npm run test:browser`.
- Database/runtime diagnostic commands including `npm run doctor` and `npm run verify`.
- Tests for report price calculations/access, customer sales scoping, customer balances, and browser presentation.

**Verification evidence:** GitHub Actions run [48310634338](https://github.com/HMDelima25/scrum_oopsie/actions/runs/48310634338) on main commit `ad8eab5` passed `npm ci`, `npm test`, and `npm run test:browser`. Earlier checks for PRs #118 and #119 failed at the browser-test step; later checks for #122 and #123 and the subsequent main run passed. Local testing could not be run in this environment because Node.js was unavailable. No live database verification is claimed. `npm run verify` checks the configured live project; follow the backend setup guide and do not use it as a disposable-fixture test.

## Deployment and release notes
- `render.yaml` configures a Node.js 22 web service, installs production dependencies, starts the app with `npm start`, and uses `/api/health` as its health check.
- Deployment secrets are expected through environment settings and must not be included in the report or repository.
- A healthy deployment, correct production database, final migration state, and final user acceptance were not verified in the materials available for this report.

## Lessons and recommendations
1. Keep the task board, PRs, test results, and sprint reports linked so the team can report velocity and scope accurately.
2. Require peer review and acceptance evidence before treating work as Done, consistent with the project Definition of Done.
3. Reconcile database/schema changes before a release and test migrations in the intended environment.
4. Separate isolated test data from real customer and employee records during demonstrations.
5. Record the final demo feedback, peer evaluation receipt, and release decision before submitting the report.

## Final project conclusion
The repository contains substantial HOPE ERP functionality across the planned modules, including Sales/Reports work evidenced in recent changes and associated tests. The available records do not establish Sprint 4 velocity, completion of every planned task, final test results, live deployment readiness, or Product Owner/instructor acceptance. The project should be described as **implemented with final verification and acceptance evidence pending**, unless the team supplies those records.

## Appendices / evidence to attach
- Final Sprint 4 task map and milestone snapshot.
- Approved PR links and release commit.
- Full integration/browser test output and database verification record.
- Demo date, attendees, screenshots, feedback, and acceptance decision.
- Completed peer evaluations, submitted according to instructor confidentiality rules.

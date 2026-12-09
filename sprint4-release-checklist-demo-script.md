# Sprint 4 Release Checklist and Final Demo Script

**Project:** HOPE ERP | **Task:** S4-SM-03 | **Owner:** Honey Mae D. Delima | **Sprint:** 4

**Prepared:** December 9, 2026  
**Release status:** Automated checks passed on the latest GitHub Actions run reviewed; live deployment, final demo, and acceptance are not verified.

## 1. Release checklist

Record a result and evidence for each item before calling the release ready. A checked box alone is not evidence; add a link, test output, screenshot, or verifier.

| Check | Result | Evidence / owner |
|---|---|---|
| Confirm the final release branch and commit; all intended work is merged through reviewed PRs. | Not verified | Record commit/PR links; Scrum Master |
| Confirm the Sprint 4 board has no unresolved release-blocking tasks and verify approved Sprint 3 carryover. | Not verified | Record board/milestone link; Scrum Master |
| Confirm the application runs on the documented Node.js 22 runtime and complete a clean dependency install. | Passed in GitHub Actions | `npm ci` passed on main commit `ad8eab5` in run [48310634338](https://github.com/HMDelima25/scrum_oopsie/actions/runs/48310634338); Developer |
| Run the full integration suite and save the complete result. | Passed in GitHub Actions | `npm test` passed on main commit `ad8eab5` in run [48310634338](https://github.com/HMDelima25/scrum_oopsie/actions/runs/48310634338); Tester |
| Run the required browser suite and review its report; distinguish known expected failures from real failures. | Passed in latest main run | `npm run test:browser` passed in run [48310634338](https://github.com/HMDelima25/scrum_oopsie/actions/runs/48310634338). Earlier PR checks #118 and #119 failed at the browser-test step; later main run is green. Review its artifact/report; Tester |
| Verify database migrations against the intended environment; do not replay base migrations on a live database. | Not verified | Follow `.documentation/BACKEND-SETUP.md`; DB Admin |
| Run `npm run doctor` and confirm all required environment settings are present without exposing their values. | Not run here | Save sanitized output; DevSecOps |
| Verify the deployed service health endpoint returns healthy status. | Not verified | Render health check is configured at `/api/health`; DevSecOps |
| Verify administrator report access and customer-only data boundaries with approved test accounts. | Covered by passing integration suite | Report and customer-sales tests are included in `npm test`; retain the run result and fixture evidence; Tester |
| Verify the product report displays sale-time recorded values separately from the current product price. | Covered by passing integration suite | `testing/product-sales-report.test.js` is included in `npm test`; Tester |
| Verify customer sales, transaction details, balance, and payment history are visible only to the linked customer account. | Covered by passing integration suite | Customer sales and balance tests are included in `npm test`; Tester |
| Check desktop and compact/mobile layouts, empty states, loading states, and error states. | Not run here | Record viewport sizes and screenshots; UI/UX |
| Confirm demo data is synthetic or approved and that no live customer/employee records will be changed during the demo. | Not verified | Confirm with DB Admin |
| Confirm the final report, peer-evaluation collection, and review/retrospective materials are ready. | Documents prepared; responses pending | Final report and evaluation tracker are prepared; actual peer submissions and meeting decisions are not recorded |
| Obtain final reviewer/instructor acceptance and record the release decision. | Not recorded | Record name, date, and decision after review |

### Release decision
- **Decision:** Not recorded
- **Build / commit:** Not recorded
- **Verified by:** Not recorded
- **Date:** Not recorded
- **Open release blockers:** Not confirmed; complete the checklist above and attach evidence.

## 2. Suggested final demo script (about 8–10 minutes)

Use the configured, verified application and synthetic demo accounts. Do not display credentials, secrets, or real personal/customer data.

### 0:00–0:45 — Welcome and goal
**Presenter:** “This is HOPE ERP. We’ll show the Sales and Reports work, including how administrators review product sales and how a customer sees only their own transactions and payment information.”

State the build/commit being demonstrated and whether the test checklist has passed. Do not claim a check passed unless its evidence is available.

### 0:45–3:30 — Administrator product sales report
1. Sign in with an approved administrator demo account.
2. Open the dashboard or Sales page containing the Product Sales report.
3. Show product search by name/code and the customer/company filter.
4. Open a product’s sales details. Point out units sold, transaction count, recorded sales value, and current unit price.
5. Explain that recorded sales use the effective price on each sale date; the current price is shown separately.
6. If prepared, show an empty/no-match state and an administrator-only access check.

**Pass evidence:** the selected customer filter narrows results; historical sale values are not recalculated using today’s price; an unauthorized account cannot access the report.

### 3:30–6:30 — Customer sales and payments
1. Sign out and sign in with a customer demo account linked to the demonstration customer.
2. Open Sales history and choose a transaction.
3. Show its date, detail lines, totals, paid amount, and outstanding balance.
4. Open payment history and show the payment entries for that customer.
5. Sign in as a different customer (or use an isolated request check) and verify the first customer’s records are not accessible.

**Pass evidence:** each customer sees only their own sales and payments; empty history/balance states are clear; cross-customer access is denied.

### 6:30–7:30 — Security and verification
1. Briefly show the role/permission boundary and the relevant integration-test files:
   - `testing/product-sales-report.test.js`
   - `testing/customer-sales.test.js`
   - `testing/customer-balance.test.js`
2. State the actual test-run result and any known expected failures. If the suite was not run, say so plainly.
3. Confirm no live records were changed for the demonstration.

### 7:30–8:30 — Close and feedback
Summarize what was demonstrated, list any known limitations/blockers, and ask the Product Owner/instructor:
- Does the demonstrated behavior meet the accepted Sprint 4 stories?
- Is any issue a release blocker?
- Is the release accepted, accepted with follow-up, or not accepted?

Record the answers and decision in the final review report.

## 3. Demo record
- **Date / time:** Not recorded
- **Presenter(s):** Not recorded
- **Attendees:** Not recorded
- **Build/commit shown:** Not recorded
- **Actual test result:** GitHub Actions run [48310634338](https://github.com/HMDelima25/scrum_oopsie/actions/runs/48310634338) passed `npm ci`, `npm test`, and `npm run test:browser` on main commit `ad8eab5`; tests were not run locally in this environment.
- **Feedback / release decision:** Not recorded

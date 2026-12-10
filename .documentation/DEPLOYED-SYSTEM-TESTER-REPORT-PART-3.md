# HOPE Deployed-System Tester Report — Part 3

**Prepared:** 2026-12-10  
**Report status:** User-reported access failure; independent retest is pending  
**Target environment:** Deployed test site, URL/build identifier not supplied  
**Tester:** Not recorded

> This report complements [Part 1](./DEPLOYED-SYSTEM-TESTER-REPORT.md) and [Part 2](./DEPLOYED-SYSTEM-TESTER-REPORT-PART-2.md). This result is based on the user's report, not independent access to the deployed system.

## 1. Summary

A new account was created with a staff/employee role, and all permission checkboxes were selected. The expected staff access or interface still did not appear. This is a **reported failure**. The conversation does not specify which exact page or module was missing, whether the role assignment was visibly saved, or whether the account needed approval, so the cause is undetermined.

## 2. Follow-up test case

### QA3-01 — Staff/employee role with all permissions selected

**Priority:** High  
**Status:** Fail — user-reported; independent retest pending

1. Record the deployed site URL and build/commit identifier.
2. Create a disposable test account and assign the intended staff/employee role.
3. Select all available permission checkboxes and save.
4. Verify the account's status, role assignment, and employee association in the administrative user-management view.
5. Sign out completely, sign back in as the new account, and record the landing page and visible navigation/modules.
6. Attempt to open one page/action that should be granted, then check whether the server allows it.
7. Record any on-screen error, missing module, or redirect. Do not use a production account or grant broad permissions outside the approved test environment.

**Expected:** After the role and permissions are saved and the account is eligible to sign in, the user can access the staff workspace and permitted modules/actions. Selecting all permission boxes should result in the corresponding access being available, subject to the application's staff-role and account-status rules.

**Reported result:** The user says a new account with a staff/employee role was tested with every permission checkbox selected, but the expected access/interface did not show.

**Actual / evidence:** Exact missing page/module, account status, saved role assignment, deployed URL/build, and screenshot or error details are not yet recorded.

## 3. Retest notes

During retest, distinguish these outcomes:

- **Role assignment not saved:** The test setup did not persist; investigate the save result before judging runtime permissions.
- **Account not approved/active or not linked as staff:** Record the status/link shown by the system; do not assume checked permissions override account eligibility.
- **Role is saved but interface is missing:** Record the page URL and navigation state, then verify whether direct access is allowed. A hidden menu and a denied backend action are different results.
- **Interface is visible but actions are denied:** Record the specific action and the permission selected for it.
- **Access works after signing out and in:** Record this as a session-refresh requirement and assess whether that behavior is acceptable.

These are diagnostic checks only; no root cause has been confirmed.

## 4. Run summary

| Result | Count |
|---|---:|
| Pass | 0 |
| Fail (user-reported) | 1 |
| Not confirmed / retest evidence needed | 1 |

No independent deployed-system tests were run while preparing this report.

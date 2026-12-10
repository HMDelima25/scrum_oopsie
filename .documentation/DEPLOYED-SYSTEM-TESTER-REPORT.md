# HOPE Deployed-System Tester Report

**Prepared:** 2026-12-10  
**Report status:** Test plan prepared; shop visibility has a user-reported failure  
**Target environment:** To be supplied by the project owner  
**Deployment/build identifier:** User reports a redeploy; URL/build identifier not supplied  
**Tester:** To be assigned

## 1. Purpose

This report turns the requested role, sales, customer, payment, and staff checks into a manual test plan. It also records observations and limitations mentioned in the conversation and screenshots.

The attached screenshots are discussion context, not proof that the deployed system passed these tests. No deployed environment was accessed or tested while preparing this report.

## 2. Safety and test setup

- Use a staging deployment or an explicitly approved test environment. Do not create test sales or payments in production.
- Use synthetic customer, staff, product, and payment data. Do not use real customer credentials or personal information.
- Before testing, record the deployment URL, build/commit identifier, date, and tester.
- Prepare separate accounts for an administrator, staff member, and customer. Confirm each account's account type, customer link (for customer accounts), assigned role, and status before testing.
- Capture redacted screenshots of results. Never include passwords, tokens, or service-role credentials.
- Mark each case **Pass**, **Fail**, or **Blocked** and record observed behavior and evidence. Do not mark an unexecuted case as passed.

## 3. Conversation and screenshot observations

These are items to retest or confirm, not confirmed defects:

1. A screenshot showed a newly created test account on a dashboard with a “No Staff role” message and zero business data. The conversation later showed the customer portal working for a new account. Confirm that a customer account consistently opens the customer portal and is not treated as an internal staff account.
2. A screenshot showed a sale line with quantity `1.01`, unit price `38.27`, and line total `38.65`. The expected arithmetic is `1.01 × 38.27 = 38.6527`, rounded to `38.65`. Verify this calculation in the deployed UI and saved sale.
3. The user reports that the system was redeployed, but the shop is still not appearing. This is a user-reported failure and has not been independently reproduced. Confirm the deployment URL/build and expected shop route before testing further.
4. An earlier deployment screenshot showed a failed deployment with logs not yet available. Do not assume the current deployment is the same build; record its current status and identifier.
5. The discussion raised the need to keep customer access separate from staff access to sensitive tables and business data. This report treats that as a required access-control check.
6. The discussion described vendors as managed records rather than people who sign in. Confirm the intended policy: vendor records should not receive customer or staff login access unless the product owner explicitly requires a vendor portal.

## 4. Known scope limitations to verify

Based on the current workspace code (which may differ from the deployed build):

- The customer payment-term options are `COD`, `30D`, and `45D`. `60D` and `90D` are not currently present in the customer-term options.
- Product price history is effective-dated and is separate from customer payment terms. Updating a product price should add/update price-history information; the system does not currently define a separate price for each payment term.
- The customer portal displays account information, sales history, outstanding balance, and recorded payments. It does not provide a product catalog, cart, checkout, or customer-entered payment flow.
- The current workspace code has no customer shop/catalog page. A redeploy alone will not make a shop appear unless the deployed build includes a shop feature and its route/navigation is configured.
- A staff/admin user records sales and payments. The customer portal reflects those saved records; it is not a digital wallet.
- The portal shows recorded payment dates and amounts. An automatically calculated installment schedule or due-date calendar is not part of the current portal behavior.

If the deployed system is expected to support 60D/90D terms, term-based pricing, online checkout, a wallet, or installment due dates, record those cases as **Blocked / requirement not implemented** rather than treating missing behavior as a tester mistake.

## 5. Manual test cases

### QA-01 — Confirm deployment and test identity

**Priority:** High  
**Status:** Not run

1. Open the approved test deployment.
2. Record its URL and build/commit identifier.
3. Confirm the environment is the intended staging/test environment.
4. Sign in with the designated test accounts and verify their account types and assigned roles.

**Expected:** The deployment is available, the build is identified, and test accounts are correctly separated by account type and role.  
**Actual / evidence:** User reports a redeploy. Deployment URL/build and account behavior have not been independently verified.

### QA-02 — Shop visibility after redeployment

**Priority:** High  
**Status:** Fail — user-reported; pending independent retest

1. Record the current deployment URL and build/commit identifier.
2. Sign in with the intended customer test account.
3. Open the expected shop URL or customer navigation entry.
4. Confirm whether the shop/catalog is present; record the exact URL and what page is shown instead.
5. If the shop is still absent, confirm that the deployed build contains the shop feature and that its route/navigation is enabled. Do not treat repeated redeploys or cache clearing as proof that the feature is present.

**Expected:** If the shop is an approved feature for this deployment, the customer can reach a shop/catalog page after signing in.  
**Actual / evidence:** User reports the system was redeployed, but the shop is still not appearing. URL, build identifier, and screenshot of the current deployed result are still needed.  
**Note:** The current workspace code does not contain a customer shop/catalog page, so this may be a missing feature in the deployed build rather than a deployment-cache issue.

### QA-03 — Create, assign, and edit a role

**Priority:** High  
**Status:** Not run

1. As an authorized administrator, create a temporary role such as `QA Limited Staff`.
2. Grant only the permissions needed for the test (for example, viewing customers but not editing sales).
3. Assign the role to a test staff user.
4. Sign in as that user and verify the permitted pages/actions are available.
5. Try one action that was not granted.
6. Edit the role to add or remove a permission, then retest the affected action.

**Expected:** The assigned user gets only the granted access. Unauthorized actions are denied, and role edits take effect without exposing unrelated sensitive data.  
**Actual / evidence:** _Fill in during testing._

### QA-04 — Customer and staff access separation

**Priority:** High  
**Status:** Not run

1. Sign in using a customer account and confirm it opens the customer portal.
2. Try to open internal staff/admin pages and business-table APIs using that customer session.
3. Sign in as staff and confirm access is limited to the assigned role's permissions.
4. Confirm a customer can see only their own linked account, sales, balance, and payment history.
5. If vendors are managed records only, confirm there is no vendor login or vendor access to internal data.

**Expected:** Customers cannot access staff/admin data or another customer's records. Staff cannot perform actions beyond their assigned permissions.  
**Actual / evidence:** _Fill in during testing._

### QA-05 — Decimal quantity and line-total calculation

**Priority:** High  
**Status:** Not run

1. As authorized staff, start a test sale with a product priced at `38.27`.
2. Enter quantity `1.01`.
3. Verify the displayed line total before saving.
4. Save the sale, reopen it, and verify the persisted quantity, unit price, and total.

**Expected:** Quantity accepts decimals and the line total is `38.65` when rounded to two decimal places. The saved sale retains the same values.  
**Actual / evidence:** _Fill in during testing._

### QA-06 — Update product price and verify price history

**Priority:** High  
**Status:** Not run

1. Record a test product's current price and existing price-history entries.
2. Update the product price as an authorized user.
3. Confirm the current price changes and a new effective-dated history entry is visible.
4. Create a new sale using that product.
5. Reopen an older test sale and compare its stored total with the value before the price update.

**Expected:** The new price is visible for the applicable effective date, history is retained, and previously recorded sales are not silently repriced.  
**Actual / evidence:** _Fill in during testing._

### QA-07 — Verify customer payment-term options and term-based pricing

**Priority:** High  
**Status:** Not run

1. Open the customer create/edit form.
2. Record the available payment-term choices.
3. Check whether 30D, 45D, 60D, and 90D are available.
4. If the requirement is that terms change product prices, compare the selected term's price with the price shown on a test sale and inspect the resulting price-history entry.

**Expected:** Record exactly which terms and price behavior the deployed system supports. Do not assume a payment term automatically changes product price.

**Current-code expectation:** `COD`, `30D`, and `45D` are present; `60D`/`90D` and automatic term-specific prices are not confirmed as supported.  
**Actual / evidence:** _Fill in during testing._

### QA-08 — COD sale appears in customer portal

**Priority:** High  
**Status:** Not run

1. Use a test customer whose payment term is COD.
2. As staff/admin, record a sale for that customer using one test item.
3. Sign in as the linked customer.
4. Check Sales history, sale details, Balance & Payments, and the outstanding balance.

**Expected:** The saved sale appears only for the linked customer, with the correct item, quantity, total, and unpaid balance. The customer portal does not create the sale or charge a payment by itself.  
**Actual / evidence:** _Fill in during testing._

### QA-09 — Installment / 60-day purchase request

**Priority:** High  
**Status:** Blocked pending deployed-feature confirmation

1. Check whether a customer can be assigned a 60D term.
2. If available in the deployed build, record a test sale and inspect any displayed installment schedule and due date.
3. Check whether payments reduce the open balance and appear in payment history.

**Expected:** If the deployed build supports 60D installments, the term, schedule, due date, balance, and payments are clear and consistent. If 60D is unavailable, record this as a product limitation—not a failed tester action.

**Current-code expectation:** 60D is not in the current customer-term options, and an installment due-date schedule is not confirmed.  
**Actual / evidence:** _Fill in during testing._

### QA-10 — Record a payment and verify latest-payment history

**Priority:** High  
**Status:** Not run

1. Record a test payment against the test sale as staff/admin.
2. Check the sale's recorded payments and remaining balance.
3. Sign in as the linked customer and open Balance & Payments.
4. Verify the receipt, sale reference, payment date, and amount.
5. If multiple test payments exist, identify the most recent payment by its recorded date.

**Expected:** The portal reflects saved payment records and the updated balance. No payment should appear until it is recorded by an authorized user. This is recorded-balance behavior, not a wallet transaction.  
**Actual / evidence:** _Fill in during testing._

### QA-11 — Staff edit permissions

**Priority:** High  
**Status:** Not run

1. Sign in with the test staff account.
2. Edit a disposable test record for which the account has edit permission.
3. Save and reopen the record to verify the change.
4. Attempt to edit a record for which the account lacks permission.
5. Confirm the forbidden edit is denied and the record is unchanged.

**Expected:** Authorized edits persist; unauthorized edits are blocked. Record the exact role and permission used.  
**Actual / evidence:** _Fill in during testing._

## 6. Run summary

| Result | Count |
|---|---:|
| Pass | 0 |
| Fail (user-reported) | 1 |
| Blocked | 1 |
| Not run | 9 |

Update these counts after execution. A blocked or unsupported requirement should be reported separately from a software defect.

## 7. Defect / follow-up log

| ID | Test case | Observed result | Severity | Evidence / owner |
|---|---|---|---|---|
| — | — | _Add findings during testing._ | — | — |

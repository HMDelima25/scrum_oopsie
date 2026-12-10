# HOPE Deployed-System Tester Report — Part 2

**Prepared:** 2026-12-10  
**Report status:** Follow-up results recorded from team conversation; independent retest is pending  
**Target environment:** Redeployed test site, URL/build identifier not supplied  
**Tester:** Team member(s), names not recorded

> This report complements [Part 1](./DEPLOYED-SYSTEM-TESTER-REPORT.md). Results below are based on the shared conversation and screenshots, not direct access to the deployed system.

## 1. Summary

- **Product price update and subsequent purchase:** Reported as working, but the exact price-history entry and saved transaction line still need to be checked.
- **Shop after account creation:** More than one tester reported that it was still missing. The latest screenshot shows a Shop page shell with no visible catalog items. This remains an open, high-priority issue.
- **Quantity decimals:** Retest requested. The intended rule (whole numbers only vs. fractional quantities for some products) needs confirmation because the earlier report tested `1.01`.
- **Staff account/access:** A teammate asked for one more double-check; not confirmed in the conversation.
- **Pull request/deployment:** The team discussed pending checks, conflicts, and a PR later being closed. The final deployed commit/build was not identified.

## 2. Follow-up test cases

### QA2-01 — Verify updated product price in catalog

**Priority:** High  
**Status:** Reported pass; not independently verified

1. As an authorized staff/admin user, open **Products** and select a disposable test product.
2. Change its price and save.
3. Return to the product list and confirm the current price is updated.

**Expected:** The product list shows the newly saved current price.  
**Reported result:** The conversation shows the Toshiba Canvio 1 TB product with a current price of `$100.00`; the tester said the price had changed.  
**Evidence still needed:** Deployed URL/build and a fresh screenshot showing the saved product record.

### QA2-02 — Confirm price-history entry

**Priority:** High  
**Status:** Not confirmed

1. Open the updated product's price-history view.
2. Confirm there is a new entry for the changed price and the correct effective date.
3. Confirm the previous price remains in the history.

**Expected:** The new price is visible in price history alongside the prior price; updating the current price does not erase the old record.  
**Reported result:** The teammate instructed the tester to check price history, but the conversation does not explicitly confirm that the history entry was verified.  
**Actual / evidence:** _Fill in after retest._

### QA2-03 — Confirm a new sale uses the updated price

**Priority:** High  
**Status:** Partial pass reported; exact saved line price not confirmed

1. After changing the test product's price, create a new purchase using either the customer-facing flow (if available) or **Admin → Sales → Add sale**.
2. Confirm the new sale line uses the updated price.
3. Reopen the sale and check its saved unit price and total.
4. Reopen an older sale for the same product and confirm it retains its original price.

**Expected:** A new sale uses the price applicable to its sale date; earlier sales retain their original recorded value.  
**Reported result:** The tester said the product was purchased after the price update and shared screenshots of the updated product and sale/customer balance. The exact saved sale-line unit price is not legible/confirmed in the conversation.  
**Actual / evidence:** _Verify the sale line, total, and older sale during retest._

### QA2-04 — Retest quantity behavior

**Priority:** High  
**Status:** Retest requested; expected rule needs confirmation

1. Add a test product to a new sale and inspect the default quantity.
2. Try entering a fractional quantity, such as `1.01`.
3. Save and reopen the sale; compare quantity and line total.
4. Repeat with a product whose unit is countable (for example, `pc`) and, if applicable, a product sold by fractional measure.

**Expected:** Confirm the intended quantity policy with the product owner. If countable items must use whole quantities, fractional input should be prevented and saved quantities must remain whole. If fractional quantities are supported, the saved value and line total must be calculated consistently.

**Reported result:** The teammate asked for another check to see whether quantities still contain decimals. Earlier conversation/screenshots showed a quantity of `1.01` and a line total of `$38.65` at a unit price of `$38.27`. These observations do not establish whether fractional quantities are intended or a defect.

**Actual / evidence:** _Record the policy, product unit, entered value, saved value, and displayed total._

### QA2-05 — Customer account Shop page and catalog visibility

**Priority:** High  
**Status:** Fail — repeatedly reported; independent retest pending

1. Create or use an approved test customer account.
2. Sign in as that customer and open **Shop**.
3. Confirm whether the catalog and products load, not just the Shop page shell.
4. Repeat with a second test customer account.
5. Record whether each account is linked to the correct customer record and whether its role/account type is correct.

**Expected:** The customer Shop page should show available products or a clear empty-state message explaining why none are available.

**Reported result:** A teammate said the Shop did not appear after creating an account and then said it also happened for them. The latest screenshot shows a Shop heading/page shell with a blank content area. This clarifies Part 1: the current report is not simply that the route is absent; the catalog content is reportedly missing.

**Actual / evidence:** Reproduce on the redeployed build and capture the customer account type, Shop URL, visible page, and build identifier. Do not use real customer accounts.

### QA2-06 — Confirm staff account landing page and edit rights

**Priority:** High  
**Status:** Needs double-check

1. Sign in using a designated staff test account (not a customer account).
2. Confirm the account opens the staff workspace and displays the expected assigned role.
3. Verify an allowed edit on a disposable test record.
4. Verify a forbidden edit is denied.
5. Sign out and repeat with a customer account; confirm it opens the customer experience and cannot access staff data.

**Expected:** Staff and customer accounts are routed to their intended workspaces and permissions are enforced server-side.  
**Reported result:** A teammate asked whether the staff behavior was already okay and requested a double-check. No final result is recorded.  
**Actual / evidence:** _Fill in after retest._

### QA2-07 — Match the tested deployment to the reviewed pull request

**Priority:** Medium  
**Status:** Not confirmed

1. Record the deployed build/commit identifier.
2. Confirm the relevant changes are included in that build.
3. Check the pull request's final state and required checks; record whether it was merged, closed without merge, or superseded.
4. Confirm the deployed build corresponds to the intended branch/commit before attributing a result to the code change.

**Expected:** The team can identify exactly which reviewed commit is running in the test site.  
**Reported result:** The conversation mentioned a slow/conflicting pull request, pending checks, a later “closed” status, and difficulty confirming approval/merge behavior. No final commit or deployment identifier was provided.  
**Actual / evidence:** _Fill in from the repository and deployment dashboard._

## 3. Run summary

| Result | Count |
|---|---:|
| Pass (reported only) | 1 |
| Partial pass (reported only) | 1 |
| Fail (reported; Shop catalog blank) | 1 |
| Not confirmed / retest needed | 4 |

These are conversation-based statuses, not independently executed test results. Update the counts after a tester verifies the deployed build.

## 4. Retest evidence checklist

- [ ] Deployment URL and build/commit identifier
- [ ] Updated product row and its price-history entries
- [ ] New sale line showing the saved unit price, quantity, and total
- [ ] Older sale showing its original price
- [ ] Quantity policy confirmed and fractional-input result recorded
- [ ] Customer Shop page captured for two test accounts
- [ ] Staff account role, allowed edit, and denied edit recorded
- [ ] Pull request final state matched to deployed commit

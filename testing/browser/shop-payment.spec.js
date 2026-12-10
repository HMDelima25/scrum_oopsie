const { test, expect } = require("@playwright/test");

// A linked customer chooses cash on delivery or an installment when ordering from Shop;
// installments show up in the wallet with the next due date, amount and product.
test("Shop orders take cash on delivery or an installment, and the wallet shows the next payment", async ({ page, request }) => {
  test.setTimeout(120000);
  expect((await request.post("/_test/reset")).ok()).toBeTruthy();
  expect((await request.post("/_test/seed-product-sales")).ok()).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/UI-UX/index.html"); await page.locator("#create-account").click();
  await page.locator("#account-type").selectOption("customer");
  for (const [id, value] of Object.entries({ "first-name": "Shop", "last-name": "Buyer", "create-email": "shop@example.test", "create-username": "shop-buyer", "create-password": "Strong-password-123", "confirm-password": "Strong-password-123" })) await page.locator("#" + id).fill(value);
  await page.locator("#account-terms").check(); await page.locator("#create-form button[type=submit]").click();
  await expect(page.getByRole("group",{name:"Six-digit registration verification code"})).toBeVisible();
  const { code } = await (await request.get("/_test/registration-code")).json();
  await page.locator("#registration-digit-1").fill(code); await page.locator("#registration-verify").click();
  await expect(page.locator("#create-message")).toContainText("customer record");
  await request.post("/_test/approve-registration", { data: { email: "shop@example.test" } });
  await page.locator("#create-close").click();
  await page.locator("#email").fill("shop@example.test"); await page.locator("#password").fill("Strong-password-123");
  await page.locator("#login-form button[type=submit]").click();
  await page.waitForURL(/customer/);
  await expect(page.locator("#home-balance")).toHaveText("—");
  await expect(page.locator("#home-month-chart")).toContainText("Your purchases will chart here");
  await page.goto("/customer/wallet.html");
  await expect(page.locator("#wallet-plans")).toContainText("No active installment plans");
  await expect(page.locator("#wallet-purchases")).toContainText("No purchases yet");
  await page.goto("/customer/shop.html");
  await page.locator(".shop-card", { hasText: "QA Price History Item" }).click();
  await expect(page.locator("#product-title")).toHaveText("QA Price History Item");
  await expect(page.locator("#shop-buy")).toBeDisabled();
  await expect(page.locator("#shop-checkout-status")).toBeVisible();
  expect((await request.post("/_test/link-registration", { data: { email: "shop@example.test" } })).ok()).toBeTruthy();

  const order = async (quantity, choose) => {
    await page.goto("/customer/shop.html");
    await page.locator(".shop-card", { hasText: "QA Price History Item" }).click();
    await expect(page.locator("#product-title")).toHaveText("QA Price History Item");
    await page.locator("#shop-buy").click();
    await page.locator("#order-quantity").fill("2.75");
    await expect(page.locator("#order-quantity")).toHaveValue("2");
    await page.locator("#order-quantity").fill(String(quantity));
    await choose(page.locator("#shop-order"));
  };

  await order(4, async (dialog) => {
    await dialog.getByLabel(/Installment/).first().check();
    await expect(dialog.locator("#order-term")).toBeVisible();
    await dialog.locator("#order-term").selectOption("60");
    await expect(dialog.locator("#order-schedule")).toContainText(/^2 monthly payments: \$30\.00 due .+, \$30\.00 due .+\.$/);
    await page.screenshot({ path: "test-results/shop-payment-installment.png" });
    await dialog.locator("#order-submit").click();
  });
  await expect(page.locator("#order-confirmation")).toContainText("60-day installment");

  await order(1, async (dialog) => {
    await dialog.getByLabel(/Cash on delivery/).check();
    await expect(dialog.locator("#order-term")).toBeHidden();
    await expect(dialog.locator("#order-schedule")).toHaveText("Paid in full on delivery: $15.00.");
    await dialog.locator("#order-submit").click();
  });
  await expect(page.locator("#order-confirmation")).toContainText("paid in full");

  await page.goto("/customer/wallet.html");
  await expect(page.locator("#wallet-balance")).toHaveText("$60.00");
  await expect(page.locator("#wallet-due-note")).toHaveText("$30.00 · QA Price History Item · Payment 1 of 2");
  await page.goto("/customer/wallet.html?tab=bills");
  const upcoming = page.locator("#wallet-upcoming-list li");
  await expect(upcoming).toHaveCount(1);
  await expect(upcoming).toContainText("QA Price History Item");
  await expect(upcoming).toContainText("Installment 1 of 2");
  await expect(upcoming).toContainText("$30.00");
  await page.screenshot({ path: "test-results/shop-payment-wallet.png", fullPage: true });
});

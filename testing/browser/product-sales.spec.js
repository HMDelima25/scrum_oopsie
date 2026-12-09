const { test, expect } = require("@playwright/test");
const { password } = require("./fixtures");

async function login(page, username) {
  await page.goto("/UI-UX/index.html");
  await page.locator("#email").fill(username);
  await page.locator("#password").fill(password);
  await page.locator('#login-form button[type="submit"]').click();
}

test.beforeEach(async ({ request }) => {
  expect((await request.post("/_test/reset")).ok()).toBeTruthy();
});

test("Admin product sales report shows sale-time prices, current prices, customers and salesperson", async ({
  page,
  request,
}) => {
  expect((await request.post("/_test/seed-product-sales")).ok()).toBeTruthy();
  await login(page, "qa-admin");

  const report = page.locator("[data-product-sales-report]");
  await expect(
    report.getByRole("heading", { name: "Sales by product", exact: true }),
  ).toBeVisible();
  const product = report.locator('tr[data-product-code="QAPROD"]');
  await expect(product).toBeVisible();
  await expect(product.locator("td").nth(1)).toHaveText("3");
  await expect(product.locator("td").nth(2)).toHaveText("2");
  await expect(product.locator("td").nth(3)).toHaveText("$35.00");
  await expect(product.locator("td").nth(4)).toContainText("$15.00");

  const search = report.getByLabel("Search products by name or code");
  await search.fill("QAPROD");
  await expect(report.locator("tbody tr")).toHaveCount(1);
  await expect(product).toBeVisible();
  await expect(product.getByText("2 × $10.00", { exact: true })).toBeVisible();
  await expect(product.getByText("1 × $15.00", { exact: true })).toBeVisible();
  await search.fill("not-a-product");
  await expect(report.locator(".product-sales-empty")).toContainText(
    "No products match",
  );
  await search.fill("");
  await expect(report.locator("tbody tr")).toHaveCount(2);

  await product.locator("summary").click();
  await expect(product.getByText("QA Customer (C0001)", { exact: false })).toBeVisible();
  await expect(product.getByText("QA Company Two (C0002)", { exact: false })).toBeVisible();
  await expect(product.getByText("Salesperson: QA Seller (QAEMP)", { exact: true })).toHaveCount(2);
  await expect(product.getByText("2 × $10.00", { exact: true })).toBeVisible();
  await expect(product.getByText("1 × $15.00", { exact: true })).toBeVisible();

  await report.getByLabel("Filter by company").selectOption("C0002");
  await expect(product.locator("td").nth(1)).toHaveText("1");
  await expect(product.locator("td").nth(2)).toHaveText("1");
  await expect(product.locator("td").nth(3)).toHaveText("$15.00");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(report.getByRole("heading", { name: "Sales by product" })).toBeVisible();
  expect(
    await report.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBeTruthy();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.context().clearCookies();
  await login(page, "qa-root");
  await page.waitForURL(/dashboard/);
  await page.goto("/frontend/admin/sales/index.html");
  const salesPageReport = page.locator('[data-product-sales-report="compact"]');
  const net = salesPageReport.locator(".product-sales-net-total");
  await expect(net).toHaveText("$40.00");
  await expect(salesPageReport.locator(".product-sales-net-note")).toHaveText("3 saved sales transactions");
  await expect(salesPageReport.getByRole("listitem", { name: "QA Price History Item: $35.00" })).toBeVisible();
  // Order on the page: tabs, graph, then the table.
  const order = await page.evaluate(() => {
    const top = (selector) => document.querySelector(selector).getBoundingClientRect().top;
    return [top("#live-tabs"), top("[data-product-sales-report]"), top(".records-panel")];
  });
  expect(order[0] < order[1] && order[1] < order[2]).toBeTruthy();

  // Searching the table updates the net sales and the bars.
  await page.locator("#live-search").fill("QASALE02");
  await expect(net).toHaveText("$15.00");
  await expect(salesPageReport.locator(".product-sales-net-note")).toHaveText("1 saved sales transaction");
  await expect(salesPageReport.getByRole("listitem", { name: "QA Price History Item: $15.00" })).toBeVisible();
  await expect(salesPageReport.getByRole("listitem", { name: /QA Other Product/ })).toHaveCount(0);
  await page.screenshot({ path: "test-results/sales-compact-graph.png" });
});

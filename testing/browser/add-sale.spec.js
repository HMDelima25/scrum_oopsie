const { test, expect } = require("@playwright/test");
const { password } = require("./fixtures");

async function login(page, username) {
  await page.goto("/UI-UX/index.html");
  await page.locator("#email").fill(username);
  await page.locator("#password").fill(password);
  await page.locator('#login-form button[type="submit"]').click();
  await page.waitForURL(/dashboard/);
}

test.beforeEach(async ({ request }) => {
  expect((await request.post("/_test/reset")).ok()).toBeTruthy();
  expect((await request.post("/_test/seed-product-sales")).ok()).toBeTruthy();
});

test("Add sale uses searchable choices, a quantity stepper and the current price, then updates the table and graph", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, "qa-root");
  await page.goto("/frontend/admin/sales/index.html?view=sale-details");
  await expect(page.locator("#live-add")).toHaveText("+ Add sale");
  await page.getByRole("tab", { name: "Sales", exact: true }).click();
  await expect(page.locator("#live-add")).toHaveText("+ Add sale");
  const net = page.locator(".product-sales-net-total");
  await expect(net).toHaveText("$40.00");

  await page.locator("#live-add").click();
  const dialog = page.locator("#live-dialog");
  await expect(dialog.getByRole("heading", { name: "Add sale" })).toBeVisible();
  const saleId = dialog.locator('[name="transno"]');
  await expect(saleId).not.toHaveValue("");
  await expect(saleId).toHaveAttribute("readonly", "");

  // Customer: search by name, and the address fills in from the customer record.
  const customer = dialog.getByRole("combobox", { name: "Customer" });
  await customer.fill("QA Cust");
  await dialog.getByRole("option", { name: /C0001 · QA Customer/ }).click();
  await expect(customer).toHaveValue("C0001 · QA Customer");
  await expect(dialog.getByRole("combobox", { name: "Address" })).toHaveValue("Synthetic test data");

  // "This account" is offered first in Handled by.
  const handledBy = dialog.getByRole("combobox", { name: "Employee" });
  await handledBy.click();
  await expect(dialog.locator(".live-combo-list:visible [role=option]").first()).toContainText("This account · qa-root");
  await handledBy.press("Escape");

  // Employee: typing the exact number also works.
  const employee = dialog.getByRole("combobox", { name: "Employee" });
  await employee.fill("QAEMP");
  await employee.press("Tab");
  await expect(employee).toHaveValue("QAEMP · QA Seller");

  // Product: searchable; price is read-only and comes from the current price list.
  const product = dialog.getByRole("combobox", { name: "Product" });
  await product.fill("price hist");
  await expect(dialog.locator(".live-combo-list:visible [role=option]")).toHaveCount(1);
  await product.press("ArrowDown");
  await product.press("Enter");
  await expect(product).toHaveValue("QAPROD · QA Price History Item");
  const price = dialog.locator("[data-price]");
  await expect(price).toHaveValue("15.00");
  await expect(price).toHaveAttribute("readonly", "");

  // Quantity can be stepped or typed.
  const quantity = dialog.locator("[data-quantity]");
  await quantity.press("ArrowUp");
  await expect(dialog.locator("[data-quantity]")).toHaveValue("2");
  await expect(dialog.locator("#live-sale-total")).toHaveText("30.00");
  // A decimal quantity is cut to its whole number instead of being kept.
  await quantity.fill("1.01");
  await expect(quantity).toHaveValue("1");
  await expect(dialog.locator("#live-sale-total")).toHaveText("15.00");
  await dialog.getByRole("button", { name: "Increase quantity" }).click();
  await expect(quantity).toHaveValue("2");

  // An admin price change on the Products page reaches the open form.
  const history = await page.request.get("/api/products/QAPROD/price-history");
  const version = (await history.json()).data.version ?? null;
  expect((await page.request.post("/api/products/QAPROD/price", { data: { unitprice: 20, version } })).ok()).toBeTruthy();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(price).toHaveValue("20.00");
  await expect(dialog.locator("#live-sale-total")).toHaveText("40.00");

  // Mode of payment: cash on delivery is paid in full; an installment is split into monthly payments.
  const mode = dialog.getByLabel("Mode of payment");
  await mode.selectOption("cod");
  await expect(dialog.getByLabel("Installment term")).toBeHidden();
  await expect(dialog.locator("#live-sale-schedule")).toContainText("Paid in full on the sale date");
  await mode.selectOption("installment");
  await dialog.getByLabel("Installment term").selectOption("60");
  await expect(dialog.locator("#live-sale-schedule")).toContainText(/^2 monthly payments: 20\.00 on .+, 20\.00 on .+\.$/);
  const transno = await saleId.inputValue();

  await dialog.getByRole("button", { name: "Save sale" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".records-table tbody tr", { hasText: "QA Price History Item" })).toHaveCount(3);
  await expect(net).toHaveText("$80.00");
  const saved = page.locator(".records-table tbody tr", { hasText: transno });
  await expect(saved).toContainText("Installment · 60 days");
  await expect(saved.locator(".cell-money").last()).toHaveText("20.00");
  await page.screenshot({ path: "test-results/add-sale-after.png" });
});

test("Add sale form layout", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, "qa-root");
  await page.goto("/frontend/admin/sales/index.html");
  await page.locator("#live-add").click();
  const dialog = page.locator("#live-dialog");
  await expect(dialog.locator('[name="transno"]')).not.toHaveValue("");
  await dialog.getByRole("combobox", { name: "Product" }).click();
  await expect(dialog.locator(".live-combo-list:visible [role=option]").first()).toBeVisible();
  await page.screenshot({ path: "test-results/add-sale-dialog.png" });
});

test("Staff can add a sale only when the role grants Add Sale and Add Sale Detail", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, "qa-root");
  const roles = await (await page.request.get("/api/admin/roles?status=all&limit=200")).json();
  const role = roles.data.find((item) => item.name === "Customer Staff");
  const grant = async (rights) => {
    const current = (await (await page.request.get("/api/admin/roles?status=all&limit=200")).json()).data.find((item) => item.id === role.id);
    const response = await page.request.put(`/api/admin/roles/${role.id}`, {
      data: { name: current.name, description: current.description, status: "active", rights },
      headers: { "if-match": JSON.stringify(current.updated_at) },
    });
    expect(response.ok()).toBeTruthy();
  };
  await grant({ "customers.view": true, "sales.view": true, "sales.detailView": true });
  await page.context().clearCookies();
  await login(page, "qa-user");
  await page.goto("/UI-UX/staff/modules/sales/index.html");
  await expect(page.locator(".records-table")).toBeVisible();
  await expect(page.locator("#live-add")).toBeHidden();

  await page.context().clearCookies();
  await login(page, "qa-root");
  await grant({ "customers.view": true, "sales.view": true, "sales.add": true, "sales.detailView": true, "sales.detailAdd": true });
  await page.context().clearCookies();
  await login(page, "qa-user");
  await page.goto("/UI-UX/staff/modules/sales/index.html");
  await expect(page.locator("#live-add")).toHaveText("+ Add sale");
  await page.locator("#live-add").click();
  const dialog = page.locator("#live-dialog");
  await expect(dialog.locator('[name="transno"]')).not.toHaveValue("");
  await dialog.getByRole("combobox", { name: "Customer" }).fill("C0002");
  await dialog.getByRole("combobox", { name: "Customer" }).press("Tab");
  await dialog.getByRole("combobox", { name: "Employee" }).fill("QAEMP");
  await dialog.getByRole("combobox", { name: "Employee" }).press("Tab");
  await dialog.getByRole("combobox", { name: "Product" }).fill("QAPRO2");
  await dialog.getByRole("combobox", { name: "Product" }).press("Tab");
  await expect(dialog.locator("[data-price]")).toHaveValue("5.00");
  // Quantities are whole numbers: a decimal is cut off and letters are ignored.
  await dialog.locator("[data-quantity]").fill("1.01");
  await expect(dialog.locator("[data-quantity]")).toHaveValue("1");
  await dialog.locator("[data-quantity]").pressSequentially(".5e");
  await expect(dialog.locator("[data-quantity]")).toHaveValue("15");
  await dialog.locator("[data-quantity]").fill("3");
  await expect(dialog.locator("#live-sale-total")).toHaveText("15.00");
  await dialog.getByRole("button", { name: "Save sale" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".records-table tbody tr", { hasText: "QA Other Product" })).toHaveCount(2);
  await expect(page.locator(".product-sales-net-total")).toHaveText("$55.00");

  // A sale handled by "This account" saves with no employee number.
  await page.locator("#live-add").click();
  await dialog.getByRole("combobox", { name: "Customer" }).fill("C0001");
  await dialog.getByRole("combobox", { name: "Customer" }).press("Tab");
  await dialog.getByRole("combobox", { name: "Employee" }).click();
  await dialog.getByRole("option", { name: /This account/ }).click();
  await dialog.getByRole("combobox", { name: "Product" }).fill("QAPRO2");
  await dialog.getByRole("combobox", { name: "Product" }).press("Tab");
  await expect(dialog.locator("[data-price]")).toHaveValue("5.00");
  await dialog.getByRole("button", { name: "Save sale" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".records-table tbody tr", { hasText: "QA Other Product" })).toHaveCount(3);
  await expect(page.locator(".product-sales-net-total")).toHaveText("$60.00");
});

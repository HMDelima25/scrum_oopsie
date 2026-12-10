const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { createDatabase } = require("./helpers/database");
const createApp = require("../backend/src/app");

test("Customer linking is protected, validated, unique, and audited", async (t) => {
  const db = await createDatabase();
  const app = createApp({
    db,
    sessionSecret: "customer-link-test-secret-".repeat(3),
    origins: [],
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.pg.close();
  });

  const password = "Customer-link-test-password-2026!";
  const passwordHash = await bcrypt.hash(password, 4);
  const accounts = (
    await db.pg.query(
      `INSERT INTO users(email,name,username,password_hash,role,status,account_type)
       VALUES
         ('link-root@example.test','Link Root','link-root',$1,'superadmin','approved','employee'),
         ('link-admin@example.test','Link Admin','link-admin',$1,'admin','approved','employee'),
         ('link-user@example.test','Link User','link-user',$1,'user','approved','employee'),
         ('customer-one@example.test','Customer One','customer-one',$1,'user','approved','customer'),
         ('customer-two@example.test','Customer Two','customer-two',$1,'user','approved','customer'),
         ('customer-pending@example.test','Customer Pending','customer-pending',$1,'user','pending','customer')
       RETURNING id,email`,
      [passwordHash],
    )
  ).rows;
  const id = (email) => accounts.find((account) => account.email === email).id;
  await db.pg.query(
    `INSERT INTO customer(custno,custname,payterm)
     VALUES
       ('C1001','Active Customer','30D'),
       ('C1002','Inactive Customer','COD'),
       ('C1003','Second Active Co','45D')`,
  );
  await db.pg.query("UPDATE customer SET is_deleted=true WHERE custno='C1002'");

  const base = `http://127.0.0.1:${server.address().port}`;
  async function login(email) {
    const response = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier: email, password }),
    });
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    return { response, cookie };
  }
  async function link(cookie, accountId, custno) {
    const response = await fetch(`${base}/api/admin/users/${accountId}/customer-link`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ custno }),
    });
    return { status: response.status, body: await response.json() };
  }
  async function lookup(cookie, custno) {
    const response = await fetch(
      `${base}/api/admin/customer-records/${custno}`,
      { headers: cookie ? { cookie } : {} },
    );
    return { status: response.status, body: await response.json() };
  }

  const admin = await login("link-admin@example.test");
  assert.equal(admin.response.status, 200);
  const accountList = await fetch(`${base}/api/admin/users?status=all`, {
    headers: { cookie: admin.cookie },
  }).then((response) => response.json());
  const unlinkedAccount = accountList.data.find(
    (account) => account.email === "customer-two@example.test",
  );
  assert.equal(unlinkedAccount.account_type, "customer");
  assert.equal(unlinkedAccount.customer_custno, null);
  assert.equal((await lookup(admin.cookie, "C1003")).body.data.custname, "Second Active Co");
  assert.equal((await lookup(admin.cookie, "C1002")).status, 404);
  const linked = await link(admin.cookie, id("customer-one@example.test"), "C1001");
  assert.equal(linked.status, 200, JSON.stringify(linked.body));
  assert.equal(linked.body.data.customer_custno, "C1001");
  assert.equal((await lookup(admin.cookie, "C1001")).status, 409);
  const linkedLogin = await login("customer-one@example.test");
  assert.equal(linkedLogin.response.status, 200);
  const linkedAuthData = (await linkedLogin.response.json()).data;
  assert.equal(linkedAuthData.account_type, "customer");
  assert.equal(linkedAuthData.customer_linked, true);
  assert.equal(linkedAuthData.portal_status, "ready");
  const meResponse = await fetch(`${base}/api/auth/me`, {
    headers: { cookie: linkedLogin.cookie },
  });
  const meData = (await meResponse.json()).data;
  assert.equal(meData.account_type, linkedAuthData.account_type);
  assert.equal(meData.customer_linked, linkedAuthData.customer_linked);
  assert.equal(meData.portal_status, linkedAuthData.portal_status);
  for (const page of [
    "/customer/index.html",
    "/customer/account.html",
    "/customer/payments.html",
  ]) {
    const response = await fetch(`${base}${page}`, {
      headers: { cookie: linkedLogin.cookie },
      redirect: "manual",
    });
    assert.equal(response.status, 200);
  }
  const audit = (
    await db.pg.query(
      `SELECT action,old_values->>'customer_custno' AS old_custno,
              new_values->>'customer_custno' AS new_custno,action_by
       FROM audit_log WHERE table_name='users' AND record_key=$1
       ORDER BY audit_id DESC LIMIT 1`,
      [id("customer-one@example.test")],
    )
  ).rows[0];
  assert.deepEqual(audit, {
    action: "EDIT",
    old_custno: null,
    new_custno: "C1001",
    action_by: "Link Admin",
  });

  assert.equal((await link(admin.cookie, id("customer-two@example.test"), "C1001")).status, 409);
  assert.equal((await link(admin.cookie, id("customer-one@example.test"), "C1002")).status, 409);
  assert.equal((await link(admin.cookie, id("customer-two@example.test"), "C1002")).status, 400);
  assert.equal((await link(admin.cookie, id("link-user@example.test"), "C1002")).status, 400);
  assert.equal((await link(admin.cookie, id("customer-pending@example.test"), "C1002")).status, 400);
  assert.equal((await link("", id("customer-two@example.test"), "C1001")).status, 401);

  const employee = await login("link-user@example.test");
  assert.equal(employee.response.status, 200);
  assert.equal((await lookup(employee.cookie, "C1001")).status, 403);
  assert.equal((await link(employee.cookie, id("customer-two@example.test"), "C1001")).status, 403);
  assert.equal((await lookup("", "C1001")).status, 401);
  const unlinkedCustomer = await login("customer-two@example.test");
  const openPortal = await fetch(`${base}/customer/index.html`, {
    headers: { cookie: unlinkedCustomer.cookie },
    redirect: "manual",
  });
  assert.equal(openPortal.status, 200);
  for (const path of ["/api/customer/profile", "/api/customer/sales", "/api/customer/payments"]) {
    const response = await fetch(base + path, { headers: { cookie: unlinkedCustomer.cookie } });
    assert.equal(response.status, 403);
  }
  const anonymousPortal = await fetch(`${base}/customer/index.html`, {
    redirect: "manual",
  });
  assert.equal(anonymousPortal.status, 302);
  assert.equal(anonymousPortal.headers.get("location"), "/UI-UX/index.html");
  const anonymousPortalAlias = await fetch(`${base}/frontend/customer/`, {
    redirect: "manual",
  });
  assert.equal(anonymousPortalAlias.status, 302);
  assert.equal(anonymousPortalAlias.headers.get("location"), "/customer/index.html");

  const employeePortal = await fetch(`${base}/customer/index.html`, {
    headers: { cookie: employee.cookie },
    redirect: "manual",
  });
  assert.equal(employeePortal.status, 302);
  assert.equal(employeePortal.headers.get("location"), "/UI-UX/modules/dashboard/index.html");

  const root = await login("link-root@example.test");
  assert.equal(root.response.status, 200);
  const superadminLinked = await link(
    root.cookie,
    id("customer-two@example.test"),
    "C1003",
  );
  assert.equal(superadminLinked.status, 200);
  assert.equal(superadminLinked.body.data.customer_custno, "C1003");
  assert.equal((await lookup(root.cookie, "C1003")).status, 409);
});

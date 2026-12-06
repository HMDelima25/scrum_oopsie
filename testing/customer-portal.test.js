const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { createDatabase } = require("./helpers/database");
const createApp = require("../backend/src/app");

test("Customer portal APIs require the linked account and only expose its own profile", async (t) => {
  const db = await createDatabase();
  const password = "Customer-profile-test-password-2026!";
  const passwordHash = await bcrypt.hash(password, 4);
  await db.pg.exec(`
    INSERT INTO customer(custno,custname,address,payterm) VALUES
      ('CP001','Profile Customer One','One Main Street','30D'),
      ('CP002','Profile Customer Two','Two Main Street','COD'),
      ('CP003','Inactive Customer','Old Address','45D');
    UPDATE customer SET is_deleted=true WHERE custno='CP003';
  `);
  const accounts = (
    await db.pg.query(
      `INSERT INTO users(email,name,username,password_hash,role,status,account_type,customer_custno)
       VALUES
         ('profile-one@example.test','Profile One','profile-one',$1,'user','approved','customer','CP001'),
         ('profile-two@example.test','Profile Two','profile-two',$1,'user','approved','customer','CP002'),
         ('profile-inactive@example.test','Inactive Profile','profile-inactive',$1,'user','approved','customer','CP003'),
         ('profile-unlinked@example.test','Unlinked Profile','profile-unlinked',$1,'user','approved','customer',NULL),
         ('profile-employee@example.test','Portal Employee','profile-employee',$1,'user','approved','employee',NULL)
       RETURNING id,email`,
      [passwordHash],
    )
  ).rows;

  const app = createApp({
    db,
    sessionSecret: "customer-profile-test-secret-".repeat(3),
    origins: [],
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.pg.close();
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  async function login(email) {
    const response = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier: email, password }),
    });
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
    };
  }
  async function request(cookie, path, method = "GET", body) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  const customerOne = await login("profile-one@example.test");
  const customerTwo = await login("profile-two@example.test");
  const inactive = await login("profile-inactive@example.test");
  const unlinked = await login("profile-unlinked@example.test");
  const employee = await login("profile-employee@example.test");
  for (const account of [customerOne, customerTwo, inactive, unlinked, employee])
    assert.equal(account.status, 200);

  assert.equal((await request(null, "/api/customer/profile")).status, 401);
  assert.equal((await request(null, "/api/customer/profile", "PATCH", { address: "New Address" })).status, 401);

  const ownProfile = await request(customerOne.cookie, "/api/customer/profile");
  assert.equal(ownProfile.status, 200, JSON.stringify(ownProfile.body));
  assert.deepEqual(ownProfile.body.data, {
    custno: "CP001",
    custname: "Profile Customer One",
    address: "One Main Street",
    payterm: "30D",
  });
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/profile?custno=CP002")).status,
    403,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/profile/CP002")).status,
    403,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/profile", "PATCH", {
      custno: "CP002",
      address: "Attempted takeover",
    })).status,
    403,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/profile", "PATCH", {
      custname: "Changed name",
    })).status,
    400,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/profile", "PATCH", {
      address: "   ",
    })).status,
    400,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/profile", "PATCH", {
      address: "A".repeat(51),
    })).status,
    400,
  );

  const saved = await request(
    customerOne.cookie,
    "/api/customer/profile",
    "PATCH",
    { address: "  101 Customer Lane  " },
  );
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.data.address, "101 Customer Lane");
  assert.equal(
    (await request(customerTwo.cookie, "/api/customer/profile")).body.data.custno,
    "CP002",
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customers/CP002")).status,
    403,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customers?custno=CP002")).status,
    403,
  );
  assert.equal((await request(unlinked.cookie, "/api/customer/profile")).status, 403);
  assert.equal((await request(inactive.cookie, "/api/customer/profile")).status, 403);
  assert.equal((await request(employee.cookie, "/api/customer/profile")).status, 403);

  const audit = (
    await db.pg.query(
      `SELECT action,old_values->>'address' AS old_address,
              new_values->>'address' AS new_address,action_by
       FROM audit_log WHERE table_name='customer' AND record_key='CP001'
       ORDER BY audit_id DESC LIMIT 1`,
    )
  ).rows[0];
  assert.deepEqual(audit, {
    action: "EDIT",
    old_address: "One Main Street",
    new_address: "101 Customer Lane",
    action_by: "Profile One",
  });
  assert.deepEqual(
    (
      await db.pg.query(
        "SELECT custno,address FROM customer WHERE custno IN ('CP001','CP002') ORDER BY custno",
      )
    ).rows,
    [
      { custno: "CP001", address: "101 Customer Lane" },
      { custno: "CP002", address: "Two Main Street" },
    ],
  );
  await db.pg.exec("SET ROLE anon");
  try {
    await assert.rejects(
      db.pg.query(
        "SELECT hope_update_customer_address('00000000-0000-0000-0000-000000000000','No access')",
      ),
      /permission denied/,
    );
  } finally {
    await db.pg.exec("RESET ROLE");
  }
});

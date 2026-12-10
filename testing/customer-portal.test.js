const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("node:crypto");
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

  await t.test("Shop uses current prices and records a customer-scoped sale once", async () => {
    await db.pg.exec(`
      INSERT INTO product(prodcode,description,unit,shop_image_tile,shop_model_image) VALUES ('SHOP01','Shop Test Item','pkg',5,2);
      INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES ('SHOP01','2020-01-01',10);
    `);
    const item = "/api/customer/shop/SHOP01";
    assert.equal((await request(null, item)).status, 401);
    assert.equal((await request(employee.cookie, item)).status, 403);
    assert.equal((await request(unlinked.cookie, item)).body.data.prodcode, "SHOP01");
    const unlinkedShop = await request(unlinked.cookie, "/api/customer/shop");
    assert.equal(unlinkedShop.status, 200);
    assert.ok(unlinkedShop.body.data.some((product) => product.prodcode === "SHOP01"));
    const emptyWallet = await request(unlinked.cookie, "/api/customer/wallet");
    assert.equal(emptyWallet.status, 200);
    assert.equal(emptyWallet.body.data.outstanding_balance, null);
    assert.deepEqual(emptyWallet.body.data.months, []);
    for (const path of ["/api/customer/sales", "/api/customer/payments"]) {
      const empty = await request(unlinked.cookie, path);
      assert.equal(empty.status, 200);
      assert.deepEqual(empty.body.data, []);
    }
    const listing = await request(customerOne.cookie, "/api/customer/shop?limit=100");
    assert.equal(listing.status, 200);
    assert.ok(listing.body.data.some((product) => product.prodcode === "SHOP01"));
    assert.equal(listing.body.data.find((product) => product.prodcode === "SHOP01").image_tile, 5);
    assert.equal((await request(customerOne.cookie, item)).body.data.image_tile, 5);
    assert.equal(listing.body.data.find((product) => product.prodcode === "SHOP01").model_image, 2);
    assert.equal((await request(customerOne.cookie, item)).body.data.model_image, 2);
    assert.equal(Number((await request(customerOne.cookie, item)).body.data.unitprice), 10);
    await db.pg.exec("INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES ('SHOP01','2021-01-01',12.50)");
    const order = { id: randomUUID(), quantity: 3, unitPrice: 10, paymentMode: "installment", installmentDays: 60 };
    const submit0 = (body) => request(customerOne.cookie, item + "/orders", "POST", body);
    assert.equal((await submit0({ ...order, installmentDays: 20 })).status, 400);
    assert.equal((await submit0({ ...order, paymentMode: "card" })).status, 400);
    const submit = (cookie, body) => request(cookie, item + "/orders", "POST", body);
    assert.equal((await submit(unlinked.cookie, order)).status, 403);
    assert.equal((await submit(customerOne.cookie, order)).status, 409);
    assert.equal(Number((await request(customerOne.cookie, item)).body.data.unitprice), 12.5);
    order.unitPrice = 12.5;
    const placed = await submit(customerOne.cookie, order);
    assert.equal(placed.status, 201, JSON.stringify(placed.body));
    assert.equal(Number(placed.body.data.total), 37.5);
    assert.equal(placed.body.data.payment_mode, "installment");
    assert.equal(placed.body.data.installment_days, 60);
    const transno = placed.body.data.transno;
    assert.match(transno, /^TR\d{6}$/);
    assert.deepEqual((await submit(customerOne.cookie, order)).body.data, placed.body.data);
    assert.equal((await submit(customerTwo.cookie, order)).status, 409);
    const { rows } = await db.pg.query("SELECT custno, quantity FROM customer_shop_order");
    assert.deepEqual(rows, [{ custno: "CP001", quantity: 3 }]);
    const history = await request(customerOne.cookie, "/api/customer/sales");
    assert.ok(history.body.data.some((sale) => sale.transno === transno && Number(sale.balance) === 37.5));
    assert.deepEqual(history.body.data.find((sale) => sale.transno === transno).products, [
      { prodcode: "SHOP01", description: "Shop Test Item", image_tile: 5, model_image: 2 },
    ]);
    await db.pg.exec("INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES ('SHOP01','2022-01-01',15)");
    const detail = await request(customerOne.cookie, "/api/customer/sales/" + transno);
    assert.equal(Number(detail.body.data.items[0].unitprice), 12.5);
    const next = await submit(customerOne.cookie, { id: randomUUID(), quantity: 2, unitPrice: 15 });
    assert.equal(next.status, 201);
    assert.equal(Number(next.body.data.total), 30);
    assert.equal(next.body.data.payment_mode, "cod");
    const paidNow = await request(customerOne.cookie, "/api/customer/sales");
    assert.equal(Number(paidNow.body.data.find((sale) => sale.transno === next.body.data.transno).balance), 0);
    const wallet = (await request(customerOne.cookie, "/api/customer/wallet")).body.data;
    assert.equal(wallet.next_due.transno, transno);
    assert.equal(Number(wallet.next_due.amount), 18.75);
    assert.equal(wallet.next_due.products, "Shop Test Item");
    assert.equal(wallet.next_due.installment_no, 1);
    assert.equal(wallet.next_due.installments, 2);
  });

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

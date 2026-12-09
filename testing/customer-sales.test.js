const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { createDatabase } = require("./helpers/database");
const createApp = require("../backend/src/app");

test("Customer sales history and details are scoped to the signed-in customer", async (t) => {
  const db = await createDatabase();
  const password = "Customer-sales-test-password-2026!";
  const passwordHash = await bcrypt.hash(password, 4);
  await db.pg.exec(`
    INSERT INTO customer(custno,custname,address,payterm) VALUES
      ('CS101','Sales Customer One','One Street','30D'),
      ('CS102','Sales Customer Two','Two Street','COD'),
      ('CS103','Sales Customer Empty','Three Street','45D');
    INSERT INTO employee(empno,firstname,lastname,hiredate)
      VALUES ('CS001','Sales','Tester','2020-01-01');
    INSERT INTO product(prodcode,description,unit) VALUES
      ('CS001A','Portal Widget','ea'),
      ('CS001B','Portal Cable','pc');
    INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES
      ('CS001A','2026-01-01',10),
      ('CS001B','2026-01-01',5);
    INSERT INTO sales(transno,salesdate,custno,empno) VALUES
      ('TR990001','2026-04-01','CS101','CS001'),
      ('TR990002','2026-04-02','CS102','CS001');
    INSERT INTO salesdetail(transno,prodcode,quantity) VALUES
      ('TR990001','CS001A',2),
      ('TR990001','CS001B',3),
      ('TR990002','CS001A',1);
    INSERT INTO payment(orno,paydate,amount,transno) VALUES
      ('OR990001','2026-04-05',10,'TR990001'),
      ('OR990002','2026-04-06',5,'TR990001'),
      ('OR990003','2026-04-07',10,'TR990002');
      ('TR990002','2026-04-02','CS102','CS001'),
      ('TR990003','2026-04-03','CS102','CS001');
    INSERT INTO salesdetail(transno,prodcode,quantity) VALUES
      ('TR990001','CS001A',2),
      ('TR990001','CS001B',3),
      ('TR990002','CS001A',1),
      ('TR990003','CS001A',1);
    INSERT INTO payment(orno,paydate,amount,transno) VALUES
      ('OR990001','2026-04-05',10,'TR990001'),
      ('OR990002','2026-04-06',5,'TR990001'),
      ('OR990003','2026-04-07',10,'TR990002'),
      ('OR990004','2026-04-08',2,'TR990003');
    UPDATE payment SET is_deleted=true WHERE orno IN ('OR990002','OR990003');
    UPDATE salesdetail SET is_deleted=true WHERE transno='TR990002';
    UPDATE sales SET is_deleted=true WHERE transno='TR990002';
  `);
  await db.pg.query(
    `INSERT INTO users(email,name,username,password_hash,role,status,account_type,customer_custno)
     VALUES
       ('sales-one@example.test','Sales One','sales-one',$1,'user','approved','customer','CS101'),
       ('sales-two@example.test','Sales Two','sales-two',$1,'user','approved','customer','CS102'),
       ('sales-empty@example.test','Sales Empty','sales-empty',$1,'user','approved','customer','CS103'),
       ('sales-employee@example.test','Sales Employee','sales-employee',$1,'user','approved','employee',NULL)`,
    [passwordHash],
  );

  const app = createApp({
    db,
    sessionSecret: "customer-sales-test-secret-".repeat(3),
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
  async function request(cookie, path) {
    const response = await fetch(`${base}${path}`, {
      headers: cookie ? { cookie } : {},
    });
    return { status: response.status, body: await response.json() };
  }

  const customerOne = await login("sales-one@example.test");
  const customerTwo = await login("sales-two@example.test");
  const emptyCustomer = await login("sales-empty@example.test");
  const employee = await login("sales-employee@example.test");
  for (const account of [customerOne, customerTwo, emptyCustomer, employee])
    assert.equal(account.status, 200);

  const history = await request(customerOne.cookie, "/api/customer/sales");
  assert.equal(history.status, 200, JSON.stringify(history.body));
  assert.equal(history.body.count, 1);
  assert.equal(history.body.data.length, 1);
  assert.equal(history.body.data[0].transno, "TR990001");
  assert.equal(history.body.data[0].salesdate.slice(0, 10), "2026-04-01");
  assert.equal(Number(history.body.data[0].total), 35);
  assert.equal(Number(history.body.data[0].paid), 10);
  assert.equal(Number(history.body.data[0].balance), 25);

  const balance = await request(customerOne.cookie, "/api/customer/balance");
  assert.equal(balance.status, 200);
  assert.equal(Number(balance.body.data.outstanding_balance), 25);
  const emptyBalance = await request(emptyCustomer.cookie, "/api/customer/balance");
  assert.equal(Number(emptyBalance.body.data.outstanding_balance), 0);

  const paymentHistory = await request(
    customerOne.cookie,
    "/api/customer/payments",
  );
  assert.equal(paymentHistory.status, 200, JSON.stringify(paymentHistory.body));
  assert.equal(paymentHistory.body.count, 1);
  assert.deepEqual(
    paymentHistory.body.data.map((payment) => ({
      orno: payment.orno,
      transno: payment.transno,
      amount: Number(payment.amount),
    })),
    [{ orno: "OR990001", transno: "TR990001", amount: 10 }],
  );
  const otherCustomerPayments = await request(
    customerTwo.cookie,
    "/api/customer/payments",
  );
  assert.equal(otherCustomerPayments.body.count, 1);
  assert.equal(otherCustomerPayments.body.data[0].orno, "OR990004");
  assert.equal(
    Number(
      (
        await request(customerTwo.cookie, "/api/customer/balance")
      ).body.data.outstanding_balance,
    ),
    8,
  );
  const emptyPayments = await request(
    emptyCustomer.cookie,
    "/api/customer/payments",
  );
  assert.equal(emptyPayments.body.count, 0);
  assert.deepEqual(emptyPayments.body.data, []);

  const detail = await request(
    customerOne.cookie,
    "/api/customer/sales/TR990001",
  );
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.equal(detail.body.data.transno, "TR990001");
  assert.deepEqual(
    detail.body.data.items.map((item) => ({
      prodcode: item.prodcode,
      description: item.description,
      unit: item.unit,
      quantity: Number(item.quantity),
      unitprice: Number(item.unitprice),
      line_total: Number(item.line_total),
    })),
    [
      {
        prodcode: "CS001A",
        description: "Portal Widget",
        unit: "ea",
        quantity: 2,
        unitprice: 10,
        line_total: 20,
      },
      {
        prodcode: "CS001B",
        description: "Portal Cable",
        unit: "pc",
        quantity: 3,
        unitprice: 5,
        line_total: 15,
      },
    ],
  );
  assert.equal(detail.body.data.payments.length, 1);
  assert.equal(detail.body.data.payments[0].orno, "OR990001");
  assert.equal(Number(detail.body.data.payments[0].amount), 10);
  assert.equal(detail.body.data.payments[0].paydate.slice(0, 10), "2026-04-05");

  const emptyHistory = await request(emptyCustomer.cookie, "/api/customer/sales");
  assert.equal(emptyHistory.status, 200);
  assert.equal(emptyHistory.body.count, 0);
  assert.deepEqual(emptyHistory.body.data, []);
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/sales/TR990002")).status,
    404,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/sales?custno=CS102")).status,
    403,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/payments?custno=CS102"))
      .status,
    403,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/sales?limit=101")).status,
    400,
  );
  assert.equal(
    (await request(customerOne.cookie, "/api/customer/sales?offset=-1")).status,
    400,
  );
  assert.equal((await request(employee.cookie, "/api/customer/sales")).status, 403);
  assert.equal((await request(employee.cookie, "/api/customer/payments")).status, 403);
  assert.equal((await request(null, "/api/customer/balance")).status, 401);
  assert.equal((await request(null, "/api/customer/payments")).status, 401);
  assert.equal((await request(null, "/api/customer/sales")).status, 401);
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { createDatabase } = require("./helpers/database");
const createApp = require("../backend/src/app");

test("Admin product sales report uses historical sale prices and current product prices", async (t) => {
  const db = await createDatabase();
  const password = "Product-sales-report-test-2026!";
  const passwordHash = await bcrypt.hash(password, 4);
  await db.pg.exec(`
    INSERT INTO customer(custno,custname,payterm) VALUES
      ('PS101','Sales Co One','COD'),
      ('PS102','Sales Co Two','30D');
    INSERT INTO employee(empno,firstname,lastname,hiredate)
      VALUES ('PS001','Maya','Seller','2020-01-01');
    INSERT INTO product(prodcode,description,unit)
      VALUES ('PS0001','Price History Widget','ea');
    INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES
      ('PS0001','2000-01-01',10),
      ('PS0001',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-10,15);
    INSERT INTO sales(transno,salesdate,custno,empno) VALUES
      ('TR550001','2000-02-01','PS101','PS001'),
      ('TR550002',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-5,'PS101','PS001'),
      ('TR550003',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-4,'PS102','PS001');
    INSERT INTO salesdetail(transno,prodcode,quantity) VALUES
      ('TR550001','PS0001',2),
      ('TR550002','PS0001',1),
      ('TR550003','PS0001',3);
  `);
  await db.pg.query(
    `INSERT INTO users(username,email,name,password_hash,role,status) VALUES
      ('report-admin','report-admin@example.test','Report Admin',$1,'admin','approved'),
      ('report-superadmin','report-superadmin@example.test','Report Superadmin',$1,'superadmin','approved'),
      ('report-staff','report-staff@example.test','Report Staff',$1,'user','approved')`,
    [passwordHash],
  );

  const app = createApp({
    db,
    sessionSecret: "product-sales-report-test-secret-".repeat(3),
    origins: [],
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.pg.close();
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  async function login(identifier) {
    const response = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
    };
  }
  async function report(cookie, query = "") {
    const response = await fetch(`${base}/api/reports/product-sales${query}`, {
      headers: cookie ? { cookie } : {},
    });
    return { status: response.status, body: await response.json() };
  }

  const admin = await login("report-admin");
  const superadmin = await login("report-superadmin");
  const staff = await login("report-staff");
  assert.equal(admin.status, 200);
  assert.equal(superadmin.status, 200);
  assert.equal(staff.status, 200);
  assert.equal((await report(null)).status, 401);
  assert.equal((await report(staff.cookie)).status, 403);

  const allCompanies = await report(admin.cookie);
  assert.equal(allCompanies.status, 200, JSON.stringify(allCompanies.body));
  assert.deepEqual(
    allCompanies.body.data.companies.map((company) => company.custno).sort(),
    ["PS101", "PS102"],
  );
  const product = allCompanies.body.data.products[0];
  assert.equal(product.prodcode, "PS0001");
  assert.equal(product.units_sold, 6);
  assert.equal(product.transaction_count, 3);
  assert.equal(product.recorded_sales_total, 80);
  assert.equal(product.current_price, 15);
  assert.equal(product.current_price_effective_date.slice(0, 10), (await db.pg.query(
    "SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-10)::text AS date",
  )).rows[0].date);
  assert.equal(product.sales.find((sale) => sale.transno === "TR550001").unitprice, 10);
  assert.equal(product.sales.find((sale) => sale.transno === "TR550001").line_total, 20);
  assert.equal(product.sales.find((sale) => sale.transno === "TR550003").line_total, 45);
  assert.equal(product.sales[0].custname, "Sales Co Two");
  assert.equal(product.sales[0].salesperson, "Maya Seller");

  const companySales = await report(admin.cookie, "?custno=PS101");
  assert.equal(companySales.status, 200);
  assert.equal(companySales.body.data.products[0].units_sold, 3);
  assert.equal(companySales.body.data.products[0].transaction_count, 2);
  assert.equal(companySales.body.data.products[0].recorded_sales_total, 35);
  assert.equal((await report(admin.cookie, "?custno=NOPE")).status, 404);
  assert.equal((await report(admin.cookie, "?custno=")).status, 400);

  const superadminReport = await report(superadmin.cookie);
  assert.equal(superadminReport.status, 200);
  assert.equal(
    superadminReport.body.data.products[0].recorded_sales_total,
    80,
  );
});

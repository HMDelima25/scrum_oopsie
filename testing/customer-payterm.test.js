const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createDatabase } = require("./helpers/database");

test("Customer payment terms cover cash on delivery and 30, 45, 60 and 90 days", async (t) => {
  const db = await createDatabase();
  t.after(() => db.pg.close());
  for (const [index, term] of ["COD", "30D", "45D", "60D", "90D"].entries())
    await db.pg.query("INSERT INTO customer(custno,custname,payterm) VALUES($1,$2,$3)", [`PT${index}`, `Term ${term}`, term]);
  const { rows } = await db.pg.query("SELECT payterm FROM customer WHERE custno LIKE 'PT%' ORDER BY custno");
  assert.deepEqual(rows.map((row) => row.payterm), ["COD", "30D", "45D", "60D", "90D"]);
  await assert.rejects(
    db.pg.query("INSERT INTO customer(custno,custname,payterm) VALUES('PT9','Bad term','15D')"),
    /pay_ck/,
  );
});

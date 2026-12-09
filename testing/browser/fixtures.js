const bcrypt = require("bcryptjs");
const { createDatabase } = require("../helpers/database");
const createApp = require("../../backend/src/app");
// Synthetic accounts only. This is not a production password or default account.
const password = "Browser-fixture-only-2026!";
async function buildFixtures(origin) {
  const db = await createDatabase();
  const hash = await bcrypt.hash(password, 4);
  const ids = {};
  const users = [
    ["qa-root", "QA Superadmin", "superadmin", "approved"],
    ["qa-admin", "QA Admin", "admin", "approved"],
    ["qa-user", "QA User", "user", "approved"],
    ["qa-basic", "QA Basic User", "user", "approved"],
    ["qa-managed", "QA Managed User", "user", "approved"],
    ["qa-pending", "QA Pending User", "user", "pending"],
    ["qa-reject", "QA Reject User", "user", "pending"],
    ["qa-blocked", "QA Blocked User", "user", "blocked"],
  ];
  for (const [username, name, role, status] of users) {
    const rights =
      role === "superadmin" || username === "qa-basic"
        ? {}
        : { "customers.view": true, "customers.add": role === "admin" };
    ids[username] = (
      await db.pg.query(
        "INSERT INTO users(username,email,name,role,status,password_hash,rights) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [
          username,
          username + "@example.test",
          name,
          role,
          status,
          hash,
          rights,
        ],
      )
    ).rows[0].id;
  }
  const staffRole = (
    await db.pg.query(
      "INSERT INTO permission_role(name,description,rights) VALUES('Customer Staff','Browser fixture role',$1) RETURNING id",
      [{ "customers.view": true }],
    )
  ).rows[0];
  await db.pg.query(
    "UPDATE users SET permission_role_id=$1 WHERE id=$2",
    [staffRole.id, ids["qa-user"]],
  );
  await db.pg.query(
    "INSERT INTO customer(custno,custname,payterm,address) VALUES('C0001','QA Customer','COD','Synthetic test data'),('C0099','QA Unlinked Record','30D','Synthetic test data')",
  );
  ids["qa-unlinked-customer"] = (
    await db.pg.query(
      "INSERT INTO users(username,email,name,role,status,password_hash,account_type) VALUES('qa-unlinked-customer','qa-unlinked-customer@example.test','QA Unlinked Customer','user','approved',$1,'customer') RETURNING id",
      [hash],
    )
  ).rows[0].id;
  const registrationMessages=[];
  const app = createApp({
    registrationMailer:async m=>registrationMessages.push(m),
    db,
    sessionSecret: "isolated-browser-fixture-secret-".repeat(2),
    origins: [origin],
  });
  return { db, app, ids, registrationMessages };
}
module.exports = { buildFixtures, password };

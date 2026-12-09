// Deliberately separate from src/server.js. Never connects to Supabase or loads .env.
const express = require("express");
const { buildFixtures } = require("./fixtures");
process.env.GOOGLE_OAUTH_ENABLED = "false";
const port = Number(process.env.BROWSER_TEST_PORT || 5179);
const origin = `http://127.0.0.1:${port}`;
(async () => {
  let state = await buildFixtures(origin);
  const wrapper = express();
  wrapper.use(express.json());
  wrapper.get("/_test/registration-code", (req,res)=>res.json({code:state.registrationMessages.at(-1)?.text.match(/code is (\d{6})/)[1]}));
  wrapper.get("/_test/ready", (req, res) => res.json({ isolated: true }));
  wrapper.get("/_test/fixtures", (req, res) => res.json({ ids: state.ids }));
  wrapper.post("/_test/approve-registration", async (req, res, next) => {
    try {
      if (typeof req.body?.email !== "string")
        return res.status(400).json({ message: "Email is required." });
      const result = await state.db.pg.query(
        "UPDATE users SET status='approved' WHERE lower(email)=lower($1) AND account_type='customer' AND status='pending' RETURNING id",
        [req.body.email],
      );
      if (!result.rowCount)
        return res.status(404).json({ message: "Pending customer not found." });
      res.json({ approved: true });
    } catch (error) {
      next(error);
    }
  });
  wrapper.post("/_test/link-registration", async (req, res, next) => {
    try {
      if (typeof req.body?.email !== "string")
        return res.status(400).json({ message: "Email is required." });
      const custno = "Z" + String(1000 + Math.floor(Math.random() * 9000));
      await state.db.pg.query(
        "INSERT INTO customer(custno,custname,payterm) VALUES($1,'Browser Customer','COD')",
        [custno],
      );
      const result = await state.db.pg.query(
        "UPDATE users SET customer_custno=$2 WHERE lower(email)=lower($1) AND account_type='customer' AND status='approved' AND customer_custno IS NULL RETURNING id",
        [req.body.email, custno],
      );
      if (!result.rowCount)
        return res.status(404).json({ message: "Approved unlinked customer not found." });
      res.json({ linked: true });
    } catch (error) {
      next(error);
    }
  });
  wrapper.post("/_test/seed-customer-sale", async (req, res, next) => {
    try {
      if (typeof req.body?.email !== "string")
        return res.status(400).json({ message: "Email is required." });
      const account = (
        await state.db.pg.query(
          "SELECT customer_custno FROM users WHERE lower(email)=lower($1) AND account_type='customer' AND status='approved' AND customer_custno IS NOT NULL",
          [req.body.email],
        )
      ).rows[0];
      if (!account)
        return res.status(404).json({ message: "Linked customer account not found." });
      await state.db.pg.query(
        "INSERT INTO employee(empno,firstname,lastname,hiredate) VALUES('BS001','Browser','Seller','2020-01-01')",
      );
      await state.db.pg.query(
        "INSERT INTO product(prodcode,description,unit) VALUES('BS001A','Portal Test Item','ea')",
      );
      await state.db.pg.query(
        "INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES('BS001A','2026-01-01',10)",
      );
      await state.db.pg.query(
        "INSERT INTO sales(transno,salesdate,custno,empno) VALUES('TR880001','2026-12-01',$1,'BS001')",
        [account.customer_custno],
      );
      await state.db.pg.query(
        "INSERT INTO salesdetail(transno,prodcode,quantity) VALUES('TR880001','BS001A',2)",
      );
      await state.db.pg.query(
        "INSERT INTO payment(orno,paydate,amount,transno) VALUES('OR880001','2026-12-02',7.5,'TR880001')",
      );
      res.json({ seeded: true });
    } catch (error) {
      next(error);
    }
  });
  wrapper.post("/_test/seed-product-sales", async (req, res, next) => {
    try {
      await state.db.pg.exec(`
        INSERT INTO customer(custno,custname,payterm) VALUES('C0002','QA Company Two','COD');
        INSERT INTO employee(empno,firstname,lastname,hiredate) VALUES('QAEMP','QA','Seller','2020-01-01');
        INSERT INTO product(prodcode,description,unit) VALUES('QAPROD','QA Price History Item','ea');
        INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES
          ('QAPROD','2000-01-01',10),
          ('QAPROD',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-10,15);
        INSERT INTO sales(transno,salesdate,custno,empno) VALUES
          ('QASALE01','2000-02-01','C0001','QAEMP'),
          ('QASALE02',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-5,'C0002','QAEMP');
        INSERT INTO salesdetail(transno,prodcode,quantity) VALUES
          ('QASALE01','QAPROD',2),
          ('QASALE02','QAPROD',1);
        INSERT INTO product(prodcode,description,unit) VALUES
          ('QAPROD','QA Price History Item','ea'),
          ('QAPRO2','QA Other Product','ea');
        INSERT INTO pricehist(prodcode,effdate,unitprice) VALUES
          ('QAPROD','2000-01-01',10),
          ('QAPROD',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-10,15),
          ('QAPRO2','2000-01-01',5);
        INSERT INTO sales(transno,salesdate,custno,empno) VALUES
          ('QASALE01','2000-02-01','C0001','QAEMP'),
          ('QASALE02',(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date-5,'C0002','QAEMP'),
          ('QASALE03','2000-02-02','C0001','QAEMP');
        INSERT INTO salesdetail(transno,prodcode,quantity) VALUES
          ('QASALE01','QAPROD',2),
          ('QASALE02','QAPROD',1),
          ('QASALE03','QAPRO2',1);
      `);
      res.json({ seeded: true });
    } catch (error) {
      next(error);
    }
  });
  wrapper.post("/_test/reset", async (req, res, next) => {
    try {
      const previous = state;
      state = await buildFixtures(origin);
      await previous.db.pg.close();
      require("../../backend/src/routes/auth.routes").resetRateLimit();
      res.json({ isolated: true });
    } catch (error) {
      next(error);
    }
  });
  wrapper.use((req, res, next) => state.app(req, res, next));
  const server = wrapper.listen(port, "127.0.0.1", () =>
    console.log(`Isolated browser test server: ${origin}`),
  );
  const close = () =>
    server.close(() => state.db.pg.close().then(() => process.exit(0)));
  process.on("SIGTERM", close);
  process.on("SIGINT", close);
})().catch(() => {
  console.error("Could not start isolated browser fixtures.");
  process.exitCode = 1;
});

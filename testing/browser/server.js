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

const router = require("express").Router();
const {
  requireUser,
  requireCustomerAccount,
} = require("../middleware/auth.middleware");
const { wrap, check, HttpError, object, text } = require("../lib/http");

router.use(requireUser, requireCustomerAccount);

function pagination(query) {
  const limitValue = query.limit ?? "50";
  const offsetValue = query.offset ?? "0";
function pagination(query, resource) {
  const limitValue = query.limit ?? "50";
  const offsetValue = query.offset ?? "0";
  const invalid = () =>
    new HttpError(400, `Invalid customer ${resource} pagination.`);
  if (
    typeof limitValue !== "string" ||
    !/^\d+$/.test(limitValue) ||
    typeof offsetValue !== "string" ||
    !/^\d+$/.test(offsetValue)
  )
    throw new HttpError(400, "Invalid sales pagination.");
  const limit = Number(limitValue);
  const offset = Number(offsetValue);
  if (limit < 1 || limit > 100 || !Number.isSafeInteger(offset))
    throw new HttpError(400, "Invalid sales pagination.");
    throw invalid();
  const limit = Number(limitValue);
  const offset = Number(offsetValue);
  if (limit < 1 || limit > 100 || !Number.isSafeInteger(offset))
    throw invalid();
  return { limit, offset };
}

router.get(
  "/profile",
  wrap(async (req, res) => {
    res.json({ status: "success", data: req.customerRecord });
  }),
);

router.get(
  "/sales",
  wrap(async (req, res) => {
    const { limit, offset } = pagination(req.query);
    const { limit, offset } = pagination(req.query, "sales");
    const result = await req.app.locals.db
      .from("sales_balance")
      .select("transno,salesdate,total,paid,balance", { count: "exact" })
      .eq("custno", req.user.customer_custno)
      .order("salesdate", { ascending: false })
      .order("transno", { ascending: false })
      .range(offset, offset + limit - 1);
    res.json({
      status: "success",
      data: check(result),
      count: result.count,
      limit,
      offset,
    });
  }),
);

router.get(
  "/balance",
  wrap(async (req, res) => {
    const balance = check(
      await req.app.locals.db
        .from("customer_balance")
        .select("outstanding_balance")
        .eq("custno", req.user.customer_custno)
        .maybeSingle(),
    );
    if (!balance) throw new HttpError(404, "Customer balance not found.");
    res.json({
      status: "success",
      data: { outstanding_balance: balance.outstanding_balance },
    });
  }),
);

router.get(
  "/payments",
  wrap(async (req, res) => {
    const { limit, offset } = pagination(req.query, "payments");
    const result = await req.app.locals.db
      .from("customer_payment_history")
      .select("orno,transno,paydate,amount", { count: "exact" })
      .eq("custno", req.user.customer_custno)
      .order("paydate", { ascending: false })
      .order("orno", { ascending: false })
      .range(offset, offset + limit - 1);
    res.json({
      status: "success",
      data: check(result),
      count: result.count,
      limit,
      offset,
    });
  }),
);

router.get(
  "/sales/:transno",
  wrap(async (req, res) => {
    const transno = text(req.params.transno, "Sales transaction", 8);
    const sale = check(
      await req.app.locals.db
        .from("sales_balance")
        .select("transno,salesdate,total,paid,balance")
        .eq("transno", transno)
        .eq("custno", req.user.customer_custno)
        .maybeSingle(),
    );
    if (!sale) throw new HttpError(404, "Sales transaction not found.");

    const lines = check(
      await req.app.locals.db
        .from("sales_line_value")
        .select("prodcode,quantity,unitprice,line_total")
        .eq("transno", transno)
        .order("prodcode"),
    );
    const products = lines.length
      ? check(
          await req.app.locals.db
            .from("product")
            .select("prodcode,description,unit")
            .in(
              "prodcode",
              lines.map((line) => line.prodcode),
            ),
        )
      : [];
    const productByCode = new Map(
      products.map((product) => [product.prodcode, product]),
    );
    const payments = check(
      await req.app.locals.db
        .from("payment")
        .select("orno,paydate,amount")
        .eq("transno", transno)
        .eq("is_deleted", false)
        .order("paydate", { ascending: false })
        .order("orno", { ascending: false }),
    );

    res.json({
      status: "success",
      data: {
        ...sale,
        items: lines.map((line) => ({
          ...line,
          description: productByCode.get(line.prodcode)?.description ?? null,
          unit: productByCode.get(line.prodcode)?.unit ?? null,
        })),
        payments,
      },
    });
  }),
);

router.patch(
  "/profile",
  wrap(async (req, res) => {
    const body = object(req.body);
    if (
      Object.keys(body).length !== 1 ||
      !Object.hasOwn(body, "address")
    )
      throw new HttpError(
        400,
        "Only the customer profile address can be updated.",
      );
    const address = text(body.address, "Address", 50);
    const profile = check(
      await req.app.locals.db.rpc("hope_update_customer_address", {
        p_actor: req.user.id,
        p_address: address,
      }),
    );
    res.json({
      status: "success",
      data: {
        custno: profile.custno,
        custname: profile.custname,
        address: profile.address,
        payterm: profile.payterm,
      },
    });
  }),
);

module.exports = router;

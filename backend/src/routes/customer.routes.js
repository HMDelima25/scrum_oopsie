const router = require("express").Router();
const {
  requireUser,
  requireCustomerAccount,
  loadCustomerRecord,
  requireLinkedCustomerRecord,
} = require("../middleware/auth.middleware");
const { wrap, check, HttpError, object, text } = require("../lib/http");

router.use(requireUser, requireCustomerAccount);

const publicProductFields = "prodcode,description,unit,unitprice";

async function withShopImages(db, products) {
  if (!products.length) return products;
  const images = check(await db.from("product").select("prodcode,shop_image_tile,shop_model_image")
    .in("prodcode", products.map(({ prodcode }) => prodcode)));
  const byCode = new Map(images.map((image) => [image.prodcode, image]));
  return products.map((product) => ({
    ...product,
    image_tile: byCode.get(product.prodcode)?.shop_image_tile ?? null,
    model_image: byCode.get(product.prodcode)?.shop_model_image ?? null,
  }));
}

async function withPurchaseProducts(db, sales) {
  if (!sales.length) return sales;
  const transactionNumbers = sales.map(({ transno }) => transno);
  const lines = [];
  const batchSize = 500;
  for (let offset = 0; ; offset += batchSize) {
    const batch = check(await db.from("sales_line_value").select("transno,prodcode")
      .in("transno", transactionNumbers).order("transno").order("prodcode")
      .range(offset, offset + batchSize - 1));
    lines.push(...batch);
    if (batch.length < batchSize) break;
  }
  const codes = [...new Set(lines.map(({ prodcode }) => prodcode))];
  const products = new Map();
  for (let offset = 0; offset < codes.length; offset += 100) {
    const batch = check(await db.from("product").select("prodcode,description,shop_image_tile,shop_model_image")
      .in("prodcode", codes.slice(offset, offset + 100)));
    for (const product of batch) products.set(product.prodcode, product);
  }
  const bySale = new Map(transactionNumbers.map((number) => [number, []]));
  for (const { transno, prodcode } of lines) {
    const product = products.get(prodcode);
    bySale.get(transno).push({
      prodcode,
      description: product?.description ?? prodcode,
      image_tile: product?.shop_image_tile ?? null,
      model_image: product?.shop_model_image ?? null,
    });
  }
  return sales.map((sale) => ({ ...sale, products: bySale.get(sale.transno) }));
}

router.get("/shop", wrap(async (req, res) => {
  const { limit, offset } = pagination(req.query, "shop");
  const result = await req.app.locals.db.from("product_current_price")
    .select(publicProductFields, { count: "exact" })
    .order("prodcode").range(offset, offset + limit - 1);
  const data = await withShopImages(req.app.locals.db, check(result));
  res.json({ status: "success", data, count: result.count });
}));

router.get("/shop/:product", wrap(async (req, res) => {
  const code = text(req.params.product, "Product code", 6);
  const product = check(await req.app.locals.db.from("product_current_price")
    .select(publicProductFields).eq("prodcode", code).maybeSingle());
  if (!product) throw new HttpError(404, "Product not found.");
  const [data] = await withShopImages(req.app.locals.db, [product]);
  res.json({ status: "success", data });
}));

router.use(loadCustomerRecord);

router.post("/shop/:product/orders", requireLinkedCustomerRecord, wrap(async (req, res) => {
  const code = text(req.params.product, "Product code", 6);
  const { id, quantity, unitPrice, paymentMode = "cod", installmentDays = null } = object(req.body);
  if (!["cod", "installment"].includes(paymentMode)
    || (paymentMode === "installment" && ![30, 45, 60, 90].includes(installmentDays))
    || (paymentMode === "cod" && installmentDays !== null))
    throw new HttpError(400, "Choose cash on delivery or an installment of 30, 45, 60 or 90 days.");
  if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    || !Number.isInteger(quantity) || quantity < 1 || quantity > 9999
    || !Number.isFinite(unitPrice) || unitPrice < 0)
    throw new HttpError(400, "Invalid order details.");
  const order = check(await req.app.locals.db.rpc("hope_place_customer_order", {
    p_actor: req.user.id, p_id: id, p_product: code, p_quantity: quantity, p_expected_price: unitPrice,
    p_payment_mode: paymentMode, p_installment_days: installmentDays,
  }));
  res.status(201).json({ status: "success", data: order });
}));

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
    throw invalid();
  const limit = Number(limitValue);
  const offset = Number(offsetValue);
  if (limit < 1 || limit > 100 || !Number.isSafeInteger(offset))
    throw invalid();
  return { limit, offset };
}

router.get(
  "/profile",
  requireLinkedCustomerRecord,
  wrap(async (req, res) => {
    res.json({ status: "success", data: req.customerRecord });
  }),
);

router.get(
  "/sales",
  wrap(async (req, res) => {
    const { limit, offset } = pagination(req.query, "sales");
    if (!req.customerRecord) return res.json({ status: "success", data: [], count: 0, limit, offset });
    const result = await req.app.locals.db
      .from("sales_balance")
      .select("transno,salesdate,total,paid,balance,payment_mode,installment_days", { count: "exact" })
      .eq("custno", req.user.customer_custno)
      .order("salesdate", { ascending: false })
      .order("transno", { ascending: false })
      .range(offset, offset + limit - 1);
    res.json({
      status: "success",
      data: await withPurchaseProducts(req.app.locals.db, check(result)),
      count: result.count,
      limit,
      offset,
    });
  }),
);

router.get(
  "/wallet",
  wrap(async (req, res) => {
    const db = req.app.locals.db;
    const customer = req.customerRecord;
    const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    if (!customer) return res.json({ status: "success", data: {
      outstanding_balance: null, has_unpaid_sales: false, next_due: null, today, payterm: null,
      totals: { purchases: 0, paid: 0, open_purchases: 0, purchases_count: 0 },
      months: [], plans: [], upcoming_payments: [], recent_purchases: [],
    } });
    const [balance, oldest, recent, schedule, totals, plans] = await Promise.all([
      db.from("customer_balance").select("outstanding_balance").eq("custno", customer.custno).maybeSingle(),
      db.from("sales_balance").select("transno,salesdate,balance").eq("custno", customer.custno)
        .gt("balance", 0).order("salesdate").order("transno").limit(1).maybeSingle(),
      db.from("sales_balance").select("transno,salesdate,total,paid,balance,payment_mode,installment_days").eq("custno", customer.custno)
        .order("salesdate", { ascending: false }).order("transno", { ascending: false }).limit(6),
      db.from("sales_next_payment")
        .select("transno,salesdate,installment_days,installment_no,installments,next_due_date,next_amount,balance,products")
        .eq("custno", customer.custno).order("next_due_date").order("transno").limit(20),
      db.from("sales_balance").select("salesdate,total,paid,balance").eq("custno", customer.custno).range(0, 4999),
      db.from("sales_installment_schedule")
        .select("transno,salesdate,installment_days,total,paid,installment_no,installments,due_date,amount,due_to_date")
        .eq("custno", customer.custno).order("salesdate", { ascending: false }).order("transno").order("installment_no")
        .range(0, 1999),
    ]);
    // Lifetime totals and every installment plan that still has money owing, with its full schedule.
    const sums = check(totals).reduce((sum, row) => ({
      purchases: sum.purchases + Number(row.total || 0), paid: sum.paid + Number(row.paid || 0),
      open: sum.open + (Number(row.balance) > 0 ? 1 : 0), count: sum.count + 1,
    }), { purchases: 0, paid: 0, open: 0, count: 0 });
    // Purchases and payments grouped by the month of the sale, oldest first.
    const monthMap = new Map();
    for (const row of check(totals)) {
      const date = row.salesdate;
      const month = date instanceof Date
        ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
        : String(date || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month)) continue;
      const entry = monthMap.get(month) ?? { month, purchases: 0, paid: 0, count: 0 };
      entry.purchases += Number(row.total || 0);
      entry.paid += Number(row.paid || 0);
      entry.count += 1;
      monthMap.set(month, entry);
    }
    const months = [...monthMap.values()].sort((left, right) => left.month.localeCompare(right.month));
    const planMap = new Map();
    for (const row of check(plans)) {
      if (Number(row.paid) >= Number(row.total)) continue;
      if (!planMap.has(row.transno)) planMap.set(row.transno, {
        transno: row.transno, salesdate: row.salesdate, installment_days: row.installment_days,
        total: row.total, paid: row.paid, balance: Number(row.total) - Number(row.paid), schedule: [],
      });
      const plan = planMap.get(row.transno);
      const covered = Number(row.paid) >= Number(row.due_to_date);
      const firstOpen = !covered && !plan.schedule.some((item) => item.status !== "paid");
      plan.schedule.push({
        installment_no: row.installment_no, installments: row.installments, due_date: row.due_date, amount: row.amount,
        status: covered ? "paid" : row.due_date < today ? "overdue" : firstOpen ? "next" : "upcoming",
      });
    }
    const activePlans = await withPurchaseProducts(db, [...planMap.values()]);
    const unpaid = check(oldest);
    const upcoming = check(schedule).map((row) => ({
      transno: row.transno, date: row.next_due_date, amount: row.next_amount, balance: row.balance,
      products: row.products, installment_no: row.installment_no, installments: row.installments,
      installment_days: row.installment_days,
    }));
    let nextDue = upcoming[0] ?? null;
    const days = { COD: 0, "30D": 30, "45D": 45, "60D": 60, "90D": 90 }[customer.payterm];
    if (!nextDue && unpaid?.salesdate && days !== undefined) {
      const due = new Date(unpaid.salesdate);
      if (!Number.isNaN(due.getTime())) {
        due.setUTCDate(due.getUTCDate() + days);
        nextDue = { date: due.toISOString().slice(0, 10), amount: unpaid.balance, transno: unpaid.transno, estimated: true };
      }
    }
    res.json({ status: "success", data: {
      outstanding_balance: check(balance)?.outstanding_balance ?? null,
      has_unpaid_sales: Boolean(unpaid),
      next_due: nextDue,
      today,
      payterm: customer.payterm ?? null,
      totals: { purchases: sums.purchases, paid: sums.paid, open_purchases: sums.open, purchases_count: sums.count },
      months,
      plans: activePlans,
      upcoming_payments: upcoming,
      recent_purchases: await withPurchaseProducts(db, check(recent)),
    } });
  }),
);

router.get(
  "/balance",
  requireLinkedCustomerRecord,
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
    if (!req.customerRecord) return res.json({ status: "success", data: [], count: 0, limit, offset });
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
  requireLinkedCustomerRecord,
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
  requireLinkedCustomerRecord,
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

const router = require("express").Router();
const {
  requireUser,
  requireCustomerRecord,
} = require("../middleware/auth.middleware");
const { allowed } = require("../lib/permissions");
const { wrap, check, HttpError } = require("../lib/http");
const reports = {
  "top-customers": "topCustomers",
  "product-master-list": "productMaster",
  "top-products": "topProducts",
  "active-employees": "activeEmployees",
  "all-employees": "allEmployees",
  "employee-job-history": "empJobHistory",
  "top-sales": "topSales",
};
router.use(requireUser, requireCustomerRecord);
async function loadActiveCompanies(db) {
  const companies = [];
  for (let offset = 0; ; offset += 1000) {
    const page = check(
      await db
        .from("customer")
        .select("custno,custname")
        .eq("is_deleted", false)
        .order("custname")
        .order("custno")
        .range(offset, offset + 999),
    );
    companies.push(...page);
    if (page.length < 1000) return companies;
  }
}
async function loadSalesLines(db, custno) {
  const lines = [];
  for (let offset = 0; ; offset += 1000) {
    let query = db
      .from("sales_line_value")
      .select(
        "transno,prodcode,quantity,salesdate,custno,empno,unitprice,line_total",
      )
      .order("salesdate", { ascending: false })
      .order("transno", { ascending: false })
      .order("prodcode");
    if (custno) query = query.eq("custno", custno);
    const page = check(await query.range(offset, offset + 999));
    lines.push(...page);
    if (page.length < 1000) return lines;
  }
}
function rounded(value) {
  return Number(Number(value).toFixed(2));
}
router.get(
  "/product-sales",
  (req, res, next) =>
    ["admin", "superadmin"].includes(req.user?.role) ||
    allowed(req.user, "sales.view")
      ? next()
      : next(new HttpError(403, "Sales access required.")),
  wrap(async (req, res) => {
    const requestedCustno = req.query.custno;
    if (
      requestedCustno !== undefined &&
      (typeof requestedCustno !== "string" ||
        !requestedCustno.trim() ||
        requestedCustno.length > 5)
    )
      throw new HttpError(400, "Choose a valid company.");

    const db = req.app.locals.db;
    const companies = await loadActiveCompanies(db);
    const custno = requestedCustno?.trim();
    if (custno && !companies.some((company) => company.custno === custno))
      throw new HttpError(404, "Company not found.");

    const lines = await loadSalesLines(db, custno);
    const productCodes = [...new Set(lines.map((line) => line.prodcode))];
    const employeeCodes = [
      ...new Set(lines.map((line) => line.empno).filter(Boolean)),
    ];
    const [products, currentPrices, employees] = await Promise.all([
      productCodes.length
        ? db
            .from("product")
            .select("prodcode,description,unit")
            .in("prodcode", productCodes)
        : { data: [], error: null },
      productCodes.length
        ? db
            .from("product_current_price")
            .select("prodcode,unitprice,effdate")
            .in("prodcode", productCodes)
        : { data: [], error: null },
      employeeCodes.length
        ? db
            .from("employee")
            .select("empno,firstname,lastname")
            .in("empno", employeeCodes)
        : { data: [], error: null },
    ]);
    const productRows = check(products);
    const priceRows = check(currentPrices);
    const employeeRows = check(employees);
    const companyByCode = new Map(
      companies.map((company) => [company.custno, company.custname]),
    );
    const productByCode = new Map(
      productRows.map((product) => [product.prodcode, product]),
    );
    const priceByCode = new Map(
      priceRows.map((price) => [price.prodcode, price]),
    );
    const employeeByCode = new Map(
      employeeRows.map((employee) => [
        employee.empno,
        [employee.firstname, employee.lastname].filter(Boolean).join(" "),
      ]),
    );
    const grouped = new Map();
    for (const line of lines) {
      let product = grouped.get(line.prodcode);
      if (!product) {
        const catalog = productByCode.get(line.prodcode);
        const currentPrice = priceByCode.get(line.prodcode);
        product = {
          prodcode: line.prodcode,
          description: catalog?.description || line.prodcode,
          unit: catalog?.unit || null,
          unitsSoldHundredths: 0,
          revenueCents: 0,
          missingPriceLines: 0,
          transactions: new Set(),
          sales: [],
          currentPrice: currentPrice?.unitprice ?? null,
          currentPriceEffectiveDate: currentPrice?.effdate ?? null,
        };
        grouped.set(line.prodcode, product);
      }
      product.unitsSoldHundredths += Math.round(Number(line.quantity) * 100);
      product.transactions.add(line.transno);
      if (line.line_total === null) product.missingPriceLines += 1;
      else product.revenueCents += Math.round(Number(line.line_total) * 100);
      product.sales.push({
        transno: line.transno,
        salesdate: line.salesdate,
        quantity: rounded(line.quantity),
        unitprice: line.unitprice === null ? null : rounded(line.unitprice),
        line_total: line.line_total === null ? null : rounded(line.line_total),
        custno: line.custno,
        custname: companyByCode.get(line.custno) || null,
        empno: line.empno,
        salesperson:
          (line.empno && employeeByCode.get(line.empno)) || null,
      });
    }

    const result = [...grouped.values()]
      .map((product) => ({
        prodcode: product.prodcode,
        description: product.description,
        unit: product.unit,
        units_sold: product.unitsSoldHundredths / 100,
        transaction_count: product.transactions.size,
        recorded_sales_total: rounded(product.revenueCents / 100),
        missing_price_lines: product.missingPriceLines,
        current_price:
          product.currentPrice === null ? null : rounded(product.currentPrice),
        current_price_effective_date: product.currentPriceEffectiveDate,
        sales: product.sales,
      }))
      .sort(
        (a, b) =>
          b.recorded_sales_total - a.recorded_sales_total ||
          a.description.localeCompare(b.description),
      );
    res.json({
      status: "success",
      data: { companies, products: result },
    });
  }),
);
router.get(
  "/:report",
  wrap(async (req, res) => {
    const report = reports[req.params.report];
    if (!report) throw new HttpError(404, "Report not found.");
    if (!allowed(req.user, `reports.${report}`))
      throw new HttpError(403, "Report access denied.");
    const top = Math.min(100, Math.max(1, parseInt(req.query.top) || 10));
    const params = {
      p_report: report,
      p_from: req.query.from || null,
      p_to: req.query.to || null,
      p_top: top,
      p_employee: req.query.employee || null,
    };
    for (const v of [params.p_from, params.p_to])
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v))
        throw new HttpError(400, "Dates must use YYYY-MM-DD.");
    if (params.p_from && params.p_to && params.p_from > params.p_to)
      throw new HttpError(400, "Start date must precede end date.");
    const data = check(await req.app.locals.db.rpc("hope_report", params));
    res.json({ status: "success", access:{role:req.user.role,rights:req.user.rights}, data });
  }),
);
module.exports = router;

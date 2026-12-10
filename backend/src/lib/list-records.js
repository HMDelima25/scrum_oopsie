const resources=require("../config/resources");
const ui=require("../config/ui.json");
const {check,HttpError}=require("./http");
const {allowed}=require("./permissions");
module.exports=async function listRecords(req,path){
 const c=resources[path];
      const readFields=(c.readFields||[]).filter(field=>field!=="outstanding_balance"||path!=="customers"||allowed(req.user,"sales.view"));
      const staffFields=[...new Set([...c.pk,...c.fields,...readFields,"updated_at"])].filter(field=>!(path==="employees"&&field==="birthdate"));
      let q = req.app.locals.db
        .from(c.listView||c.table)
        .select(
          req.user.role === "user"
            ? staffFields.join(",")
            : "*",
          {
            count: "exact",
          },
        );
      if (req.user.role === "user" || req.query.status !== "all")
        q = q.eq(
          "is_deleted",
          req.user.role !== "user" && req.query.status === "inactive",
        );
      const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));
      const offset = Math.max(0, parseInt(req.query.offset) || 0);
      const filterFields = [...new Set([...c.pk, ...(ui.listFilters[path] || [])])];
      for (const field of filterFields) {
        if (req.query[field] === undefined) continue;
        if (typeof req.query[field] !== "string" || !req.query[field].trim() || req.query[field].length > 100)
          throw new HttpError(400, "Invalid record filter.");
        q = q.eq(field, req.query[field]);
      }
      if(req.query.status!==undefined && !["active","inactive","all"].includes(req.query.status))throw new HttpError(400,"Unknown record status.");
      const queryFields=req.user.role==="user"?staffFields:[...new Set([...c.pk,...c.fields,...(c.readFields||[]),"is_deleted","stamp","updated_at"])];
      q = require("./table-query")(q,req.query,path,queryFields,c.pk,req.user).range(offset, offset + limit - 1);
      const result = await q;
      const rows = check(result);
      if(path==="customers"&&!allowed(req.user,"sales.view"))for(const row of rows)delete row.outstanding_balance;
      if (rows.length && ["products", "sales"].includes(path)) {
        const key = path === "products" ? "prodcode" : "transno";
        const computed = check(
          await req.app.locals.db
            .from(
              path === "products" ? "product_current_price" : "sales_balance",
            )
            .select(
              path === "products"
                ? "prodcode,unitprice,effdate"
                : "transno,total,paid,balance,payment_mode,installment_days",
            )
            .in(
              key,
              rows.map((row) => row[key]),
            ),
        );
        const byKey = new Map(computed.map((row) => [row[key], row]));
        for (const row of rows) {
          const extra = byKey.get(row[key]);
          if (path === "products") {
            row.current_price = extra?.unitprice ?? null;
            row.price_effective_date = extra?.effdate ?? null;
          } else {
            row.total = extra?.total ?? null;
            row.paid = extra?.paid ?? null;
            row.balance = extra?.balance ?? null;
            row.payment_terms = extra?.payment_mode === "cod" ? "Cash on delivery"
              : extra?.payment_mode === "installment" ? `Installment · ${extra.installment_days} days` : null;
          }
        }
      }
      if (rows.length && path === "sales") {
        // Each sale lists its products (from active detail lines) next to the transaction number.
        const lines = check(
          await req.app.locals.db
            .from("salesdetail")
            .select("transno,prodcode")
            .eq("is_deleted", false)
            .in("transno", rows.map((row) => row.transno))
            .order("prodcode"),
        );
        const codes = [...new Set(lines.map((line) => line.prodcode))];
        const products = codes.length
          ? check(await req.app.locals.db.from("product").select("prodcode,description").in("prodcode", codes))
          : [];
        const nameByCode = new Map(products.map((product) => [product.prodcode, product.description]));
        // Installment sales show when the next payment is due and how much it is.
        const due = check(
          await req.app.locals.db
            .from("sales_next_payment")
            .select("transno,next_due_date,next_amount")
            .in("transno", rows.map((row) => row.transno)),
        );
        const dueBySale = new Map(due.map((entry) => [entry.transno, entry]));
        for (const row of rows) {
          row.next_payment_due = dueBySale.get(row.transno)?.next_due_date ?? null;
          row.next_payment_amount = dueBySale.get(row.transno)?.next_amount ?? null;
          const saleCodes = lines.filter((line) => line.transno === row.transno).map((line) => line.prodcode);
          row.products = saleCodes.length ? saleCodes.map((code) => nameByCode.get(code) || code).join(", ") : null;
          row.product_codes = saleCodes.length ? saleCodes.join(", ") : null;
        }
      }
      return {
        status: "success",
        access:{role:req.user.role,rights:req.user.rights},
        data: rows,
        count: result.count,
        limit,
        offset,
      };
};

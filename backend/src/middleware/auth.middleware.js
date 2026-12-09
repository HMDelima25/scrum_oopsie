const { wrap, check, HttpError } = require("../lib/http");
const { allowed } = require("../lib/permissions");
const requireUser = wrap(async (req, res, next) => {
  if (!req.session.userId) throw new HttpError(401, "Please sign in.");
  const user = check(
    await req.app.locals.db
      .from("users")
      .select(
        "id,username,email,name,role,status,rights,permission_role_id,account_type,customer_custno,auth_version,is_deleted",
      )
      .eq("id", req.session.userId)
      .maybeSingle(),
  );
  if (
    !user ||
    user.status !== "approved" ||
    user.is_deleted ||
    user.auth_version !== req.session.authVersion
  ) {
    req.session.destroy(() => {});
    throw new HttpError(401, "Your session has ended. Please sign in again.");
  }
  req.user = user;
  next();
});
function requireAdmin(req, res, next) {
  if (!["admin", "superadmin"].includes(req.user?.role))
    return next(new HttpError(403, "Administrator access required."));
  next();
}
function requireSuperadmin(req, res, next) {
  if (req.user?.role !== "superadmin")
    return next(new HttpError(403, "Superadmin access required."));
  next();
}
function requireCustomerRecord(req, res, next) {
  if (req.user?.account_type === "customer" && !req.user.customer_custno)
    return next(
      new HttpError(
        403,
        "Your customer account is approved and awaiting customer-record linking. Contact a HOPE representative; customer information will remain unavailable until linking is complete.",
      ),
    );
  next();
}
function requireInternalAccount(req, res, next) {
  if (req.user?.account_type === "customer")
    return next(
      new HttpError(
        403,
        "Customer accounts can only access their customer portal.",
      ),
    );
  next();
}
const requireCustomerAccount = wrap(async (req, res, next) => {
  if (
    req.user?.account_type !== "customer" ||
    req.user.status !== "approved" ||
    req.user.is_deleted ||
    !req.user.customer_custno
  )
    throw new HttpError(
      403,
      "Customer portal access requires an approved account linked to an active customer record.",
    );
  const requestedCustno =
    req.params.custno ?? req.query.custno ?? req.body?.custno;
  if (
    requestedCustno !== undefined &&
    requestedCustno !== req.user.customer_custno
  )
    throw new HttpError(403, "You can only access your linked customer record.");
  const customer = check(
    await req.app.locals.db
      .from("customer")
      .select("custno,custname,address,payterm")
      .eq("custno", req.user.customer_custno)
      .eq("is_deleted", false)
      .maybeSingle(),
  );
  if (!customer)
    throw new HttpError(
      403,
      "Customer portal access requires an approved account linked to an active customer record.",
    );
  req.customerRecord = customer;
  next();
});
const requireCustomerPortal = wrap(async (req, res, next) => {
  if (req.user?.account_type !== "customer")
    return res.redirect("/UI-UX/modules/dashboard/index.html");
  if (!req.user.customer_custno) return res.redirect("/UI-UX/index.html");
  const customer = check(
    await req.app.locals.db
      .from("customer")
      .select("custno")
      .eq("custno", req.user.customer_custno)
      .eq("is_deleted", false)
      .maybeSingle(),
  );
  if (!customer) return res.redirect("/UI-UX/index.html");
  next();
});
function checkPermission(module, action = "view") {
  return (req, res, next) =>
    allowed(req.user, `${module}.${action}`)
      ? next()
      : next(new HttpError(403, "This action is not permitted."));
}
module.exports = {
  requireUser,
  requireAdmin,
  requireSuperadmin,
  requireCustomerRecord,
  requireInternalAccount,
  requireCustomerAccount,
  requireCustomerPortal,
  checkPermission,
};

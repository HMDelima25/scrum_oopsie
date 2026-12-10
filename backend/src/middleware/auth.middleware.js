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
function requireCustomerAccount(req, res, next) {
  if (req.user?.account_type !== "customer")
    return next(new HttpError(403, "Customer account required."));
  next();
}
const loadCustomerRecord = wrap(async (req, res, next) => {
  const requestedCustno =
    req.params.custno ?? req.query.custno ?? req.body?.custno;
  if (
    requestedCustno !== undefined &&
    requestedCustno !== req.user.customer_custno
  )
    throw new HttpError(403, "You can only access your linked customer record.");
  if (!req.user.customer_custno) return next();
  const customer = check(
    await req.app.locals.db
      .from("customer")
      .select("custno,custname,address,payterm")
      .eq("custno", req.user.customer_custno)
      .eq("is_deleted", false)
      .maybeSingle(),
  );
  req.customerRecord = customer;
  next();
});
function requireLinkedCustomerRecord(req, res, next) {
  if (!req.customerRecord)
    return next(new HttpError(403, "Customer information is available after your account is linked to an active customer record."));
  next();
}
function requireCustomerPortal(req, res, next) {
  if (req.user.account_type !== "customer")
    return res.redirect("/UI-UX/modules/dashboard/index.html");
  next();
}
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
  loadCustomerRecord,
  requireLinkedCustomerRecord,
  requireCustomerPortal,
  checkPermission,
};

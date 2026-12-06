const { check } = require("./http");

module.exports = async function authenticatedUser(db, user) {
  const isCustomer = user.account_type === "customer";
  const customerLinked = isCustomer && Boolean(user.customer_custno);
  let portalStatus = "not_applicable";

  if (isCustomer) {
    if (user.status !== "approved" || user.is_deleted) {
      portalStatus = "approval_required";
    } else if (!customerLinked) {
      portalStatus = "link_required";
    } else {
      const activeCustomer = check(
        await db
          .from("customer")
          .select("custno")
          .eq("custno", user.customer_custno)
          .eq("is_deleted", false)
          .maybeSingle(),
      );
      portalStatus = activeCustomer ? "ready" : "record_inactive";
    }
  }

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    rights: user.rights,
    account_type: user.account_type,
    customer_linked: customerLinked,
    portal_status: portalStatus,
  };
};

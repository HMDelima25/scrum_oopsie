const destinations = {
  admin: "/UI-UX/modules/dashboard/index.html",
  staff: "/UI-UX/staff/modules/dashboard/index.html",
  user: "/UI-UX/user/dashboard/index.html",
  customer: "/customer/index.html",
};

function workspaceFor(user) {
  if (user.account_type === "customer") return "customer";
  if (["admin", "superadmin"].includes(user.role)) return "admin";
  return Object.values(user.rights || {}).some((value) => value === true) ? "staff" : "user";
}

function restrictedPage(res, user, { unlinked = false } = {}) {
  const heading = "You don’t have permission to view this";
  const message = unlinked
    ? "Your customer portal becomes available after an administrator links your active customer record."
    : "Your account doesn’t have access to this workspace or page. Contact an administrator if you need access.";
  const destination = unlinked ? "/UI-UX/index.html" : destinations[workspaceFor(user)];
  const label = unlinked ? "Back to sign in" : "Back to my workspace";
  res.set("Cache-Control", "private, no-store").status(403).type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Restricted access | HOPE, Inc.</title><link rel="stylesheet" href="/frontend/admin/ui/dashboard.css">
<link rel="stylesheet" href="/frontend/admin/ui/live-admin.css"></head>
<body><main class="dashboard-shell restricted-workspace"><div class="workspace">
<article class="panel live-no-permission">
<div class="live-permission-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg></div>
<p class="eyebrow">Restricted access</p><h1>${heading}</h1><p>${message}</p>
<a class="live-permission-back" href="${destination}">${label}</a>
</article></div></main></body></html>`);
}

module.exports = { restrictedPage, workspaceFor };

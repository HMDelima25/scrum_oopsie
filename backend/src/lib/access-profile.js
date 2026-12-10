const { check } = require("./http");

async function accessProfile(req, user) {
  const authenticatedUser = await require("./authenticated-user")(
    req.app.locals.db,
    user,
  );
  let permissionRole = null;
  if (user.permission_role_id) {
    permissionRole = check(
      await req.app.locals.db
        .from("permission_role")
        .select("id,name,description,status")
        .eq("id", user.permission_role_id)
        .maybeSingle(),
    );
  }
  return {
    ...authenticatedUser,
    rights: user.rights || {},
    permission_role_id: user.permission_role_id || null,
    permission_role: permissionRole
      ? {
          id: permissionRole.id,
          name: permissionRole.name === "User" && user.account_type !== "customer" &&
            Object.values(user.rights || {}).some((allowed) => allowed === true)
            ? "Staff"
            : permissionRole.name,
          description: permissionRole.description,
          status: permissionRole.status,
        }
      : null,
    workspace:
      user.role === "superadmin" || user.role === "admin"
        ? "admin"
        : Object.values(user.rights || {}).some((allowed) => allowed === true)
          ? "staff"
          : "user",
  };
}

module.exports = accessProfile;

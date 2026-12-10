const { createClient } = require("@supabase/supabase-js");
const { HttpError, check } = require("./http");
function client(req) {
  if (!process.env.SUPABASE_PUBLISHABLE_KEY)
    throw new HttpError(503, "Google sign-in is not configured.");
  req.session.oauthStorage ||= {};
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        flowType: "pkce",
        autoRefreshToken: false,
        persistSession: true,
        detectSessionInUrl: false,
        storage: {
          getItem: (key) => req.session.oauthStorage[key] ?? null,
          setItem: (key, value) => {
            req.session.oauthStorage[key] = value;
          },
          removeItem: (key) => {
            delete req.session.oauthStorage[key];
          },
        },
      },
    },
  );
}
async function establishSession(req, user) {
  if (user.is_deleted || user.status !== "approved")
    throw new HttpError(
      403,
      user.status === "pending"
        ? "Your account is awaiting Superadmin approval."
        : user.status === "disapproved"
          ? "Your registration was disapproved. You can create a new account with this email."
          : "Your account is blocked.",
    );
  await new Promise((resolve, reject) =>
    req.session.regenerate((e) => (e ? reject(e) : resolve())),
  );
  req.session.userId = user.id;
  req.session.authVersion = user.auth_version;
  await require("./login-activity")(req, user, "google");
  await new Promise((resolve, reject) =>
    req.session.save((e) => (e ? reject(e) : resolve())),
  );
}
async function googleStart(req, res) {
  if (process.env.GOOGLE_OAUTH_ENABLED !== "true")
    throw new HttpError(
      503,
      "Google sign-in is awaiting provider configuration.",
    );
  if (req.query.link === "1" && !req.session.userId)
    throw new HttpError(401, "Sign in before linking Google.");
  if (req.query.link !== "1")
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
  req.session.oauthLinkUserId =
    req.query.link === "1" ? req.session.userId : null;
  const { data, error } = await client(req).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL("/api/auth/google/callback", process.env.APP_URL)
        .href,
      skipBrowserRedirect: true,
      scopes: "email profile",
    },
  });
  if (error || !data.url)
    throw new HttpError(503, "Google sign-in could not be started.");
  await new Promise((resolve, reject) =>
    req.session.save((e) => (e ? reject(e) : resolve())),
  );
  res.redirect(data.url);
}
async function googleCallback(req, res) {
  try {
    if (
      req.query.error ||
      typeof req.query.code !== "string" ||
      !req.session.oauthStorage
    )
      throw new HttpError(
        400,
        "Google sign-in was cancelled or expired. Try again.",
      );
    const auth = client(req);
    const { data, error } = await auth.auth.exchangeCodeForSession(
      req.query.code,
    );
    if (error || !data.session)
      throw new HttpError(
        401,
        "Google sign-in could not be verified. Try again.",
      );
    const verified = await auth.auth.getUser(data.session.access_token);
    const identity = verified.data?.user;
    if (
      verified.error ||
      !identity?.email_confirmed_at ||
      !identity.email ||
      !identity.identities?.some((i) => i.provider === "google")
    )
      throw new HttpError(401, "A verified Google account is required.");
    const db = req.app.locals.db;
    const address = identity.email.toLowerCase();
    let user;
    if (req.session.oauthLinkUserId) {
      user = check(
        await db
          .from("users")
          .select("*")
          .eq("id", req.session.oauthLinkUserId)
          .single(),
      );
      if (
        user.email !== address ||
        user.id !== req.session.userId ||
        user.auth_version !== req.session.authVersion
      )
        throw new HttpError(
          403,
          "Google must match your signed-in account email.",
        );
      check(
        await db.rpc("hope_attach_identity", {
          p_user: user.id,
          p_subject: identity.id,
        }),
      );
    } else {
      const link = check(
        await db
          .from("auth_identity")
          .select("user_id")
          .eq("provider", "google")
          .eq("subject", identity.id)
          .maybeSingle(),
      );
      if (link)
        user = check(
          await db.from("users").select("*").eq("id", link.user_id).single(),
        );
      else {
        const existing = check(
          await db
            .from("users")
            .select("*")
            .eq("email", address)
            .maybeSingle(),
        );
        if (existing) {
          // Google verified this email, so it signs in the account that owns it.
          const linked = check(
            await db
              .from("auth_identity")
              .select("subject")
              .eq("provider", "google")
              .eq("user_id", existing.id)
              .maybeSingle(),
          );
          if (linked)
            throw new HttpError(
              409,
              "This account is linked to a different Google account.",
            );
          if (!existing.is_deleted && existing.status === "disapproved")
            return choose(req, res, identity, address, existing.id);
          if (!existing.is_deleted && existing.status === "approved")
            check(
              await db.rpc("hope_attach_identity", {
                p_user: existing.id,
                p_subject: identity.id,
              }),
            );
          user = existing;
        } else return choose(req, res, identity, address, null);
      }
      if (user && user.status === "disapproved" && !user.is_deleted)
        return choose(req, res, identity, address, user.id);
    }
    delete req.session.oauthStorage;
    delete req.session.oauthLinkUserId;
    await establishSession(req, user);
    res.redirect(destinations[workspaceFor(user)]);
  } catch (error) {
    delete req.session.oauthStorage;
    delete req.session.oauthLinkUserId;
    const message = error.status
      ? error.message
      : "Google sign-in could not be completed. Try again.";
    res.redirect(
      "/UI-UX/index.html?authMessage=" + encodeURIComponent(message),
    );
  }
}
function workspaceFor(user) {
  if (user.account_type === "customer") return "customer";
  if (["admin", "superadmin"].includes(user.role)) return "admin";
  return Object.values(user.rights || {}).some((allowed) => allowed === true)
    ? "staff"
    : "user";
}
const destinations = {
  admin: "/UI-UX/modules/dashboard/index.html",
  staff: "/UI-UX/staff/modules/dashboard/index.html",
  user: "/UI-UX/user/dashboard/index.html",
  customer: "/customer/index.html",
};
const PENDING_MINUTES = 15;

// New Google email: keep the verified identity in this session and ask whether
// the person is a customer or an employee before creating the account.
async function choose(req, res, identity, address, reuseId) {
  delete req.session.oauthStorage;
  delete req.session.oauthLinkUserId;
  req.session.googlePending = {
    subject: identity.id,
    email: address,
    name: String(identity.user_metadata?.full_name || identity.user_metadata?.name || address).slice(0, 160),
    reuseId,
    expires: Date.now() + PENDING_MINUTES * 60 * 1000,
  };
  await new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));
  res.redirect("/UI-UX/index.html?google=choose");
}
function pendingIdentity(req) {
  const pending = req.session.googlePending;
  if (!pending || pending.expires < Date.now()) {
    delete req.session.googlePending;
    throw new HttpError(400, "Your Google sign-in expired. Choose Google again to continue.");
  }
  return pending;
}
async function googlePending(req, res) {
  const pending = pendingIdentity(req);
  res.json({ status: "success", data: { email: pending.email, name: pending.name } });
}
async function googleRegister(req, res) {
  const pending = pendingIdentity(req);
  const accountType = req.body?.accountType;
  if (!["customer", "employee"].includes(accountType))
    throw new HttpError(400, "Choose Customer or Employee.", "accountType");
  const db = req.app.locals.db;
  const existing = check(await db.from("users").select("*").eq("email", pending.email).maybeSingle());
  if (existing && !(existing.id === pending.reuseId && existing.status === "disapproved" && !existing.is_deleted))
    throw new HttpError(409, "An account with this email already exists. Sign in with Google again.");
  const row = { name: pending.name, email: pending.email, role: "user", status: "pending", account_type: accountType };
  const user = existing
    ? check(await db.from("users").update({ ...row, username: null, password_hash: null, customer_custno: null,
        permission_role_id: null, rights: {} }).eq("id", existing.id).select("*").single())
    : check(await db.from("users").insert(row).select("*").single());
  const already = check(await db.from("auth_identity").select("user_id").eq("provider", "google")
    .eq("subject", pending.subject).maybeSingle());
  if (!already) check(await db.rpc("hope_attach_identity", { p_user: user.id, p_subject: pending.subject }));
  delete req.session.googlePending;
  await new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));
  res.status(201).json({
    status: "success",
    message: accountType === "customer"
      ? "Your customer account was created with Google and is awaiting Superadmin approval. After approval, HOPE staff will link your customer record."
      : "Your employee account was created with Google and is awaiting Superadmin approval.",
    data: { email: user.email, account_type: user.account_type, status: user.status },
  });
}
module.exports = { googleStart, googleCallback, googlePending, googleRegister, establishSession };

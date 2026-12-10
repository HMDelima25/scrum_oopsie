const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const session = require("express-session");
const { HttpError } = require("./lib/http");
const SupabaseSessionStore = require("./lib/session-store");
module.exports = function createApp({
  db,
  store,
  sessionSecret,
  origins,
  production = false,
  recoveryMailer,
  registrationMailer,
  accountDecisionMailer,
} = {}) {
  if (!db) db = require("./config/supabase")();
  const secret = sessionSecret || process.env.SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  const runtime = require("./config/runtime")();
  const allowedOrigins = origins || runtime.origins;
  const app = express();
  app.locals.db = db;
  app.locals.recoveryMailer = recoveryMailer;
  app.locals.registrationMailer = registrationMailer;
  app.locals.accountDecisionMailer = accountDecisionMailer;
  app.locals.recoverySecret = secret;
  app.disable("x-powered-by");
  if (runtime.trustProxy) app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'"],
          "style-src": [
            "'self'",
            "'unsafe-inline'",
            "https://fonts.googleapis.com",
          ],
          "font-src": ["'self'", "https://fonts.gstatic.com"],
        },
      },
    }),
  );
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (origin && !allowedOrigins.includes(origin))
      return next(new HttpError(403, "Origin is not allowed."));
    next();
  });
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  // Health checks must not depend on session storage or write any cookies.
  app.get("/api/health", async (req, res) => {
    const controller = new AbortController();
    let timer;
    try {
      let query = db.from("users").select("id", { head: true, count: "exact" });
      if (typeof query.abortSignal === "function") query = query.abortSignal(controller.signal);
      const { error } = await Promise.race([
        query,
        new Promise((resolve, reject) => {
          timer = setTimeout(() => { controller.abort(); reject(new Error("Health timeout")); }, 3500);
        }),
      ]);
      if (error) throw error;
      res.set("Cache-Control", "no-store").json({ status: "success", database: "supabase", connected: true });
    } catch {
      res.status(503).set("Cache-Control", "no-store")
        .json({ status: "error", database: "supabase", connected: false });
    } finally {
      clearTimeout(timer);
    }
  });
  app.use(express.json({ limit: "256kb" }));
  app.use(
    session({
      name: "hope.sid",
      secret,
      resave: false,
      saveUninitialized: false,
      store: store || new SupabaseSessionStore(db),
      cookie: {
        secure: production,
        httpOnly: true,
        sameSite: "lax",
        maxAge: 86400000,
      },
    }),
  );
  const path = require("node:path");
  const projectRoot = path.resolve(__dirname, "../..");
  const frontendPages = require("./config/frontend-pages.json");
  const {
    requireUser,
    requireCustomerAccount,
  } = require("./middleware/auth.middleware");
  const { restrictedPage, workspaceFor } = require("./lib/workspace-page-access");
  const pageSession = (req, res, next) => requireUser(req, res, (error) => {
    if (error?.status === 401) return res.redirect("/UI-UX/index.html");
    next(error);
  });
  const requireCustomerPortalSession = (req, res, next) =>
    req.session.userId ? next() : res.redirect("/UI-UX/index.html");
  for (const [url, file] of Object.entries(frontendPages)) {
    if (file.startsWith("frontend/customer/")) {
      app.get("/" + file, (req, res) => res.redirect(url));
    } else if (file.endsWith("/index.html")) {
      app.get(["/" + file, "/" + file.slice(0, -"index.html".length)], (req, res) =>
        res.redirect(req.originalUrl.includes("?") ? url + req.originalUrl.slice(req.originalUrl.indexOf("?")) : url),
      );
    }
  }
  app.get(
    ["/frontend/customer", "/frontend/customer/"],
    (req, res) => res.redirect("/customer/index.html"),
  );
  for (const [page, tab] of [["sales", "history"], ["payments", "bills"]]) {
    app.get(
      [`/customer/${page}.html`, `/frontend/customer/${page}.html`],
      (req, res) => res.redirect(`/customer/wallet.html?tab=${tab}`),
    );
  }
  app.use("/frontend", express.static(path.join(projectRoot, "frontend")));
  for (const [url, file] of Object.entries(frontendPages)) {
    if (file.startsWith("frontend/customer/")) {
      app.get(
        url,
        requireCustomerPortalSession,
        pageSession,
        (req, res, next) => {
          if (workspaceFor(req.user) !== "customer") return restrictedPage(res, req.user);
          return requireCustomerAccount(req, res, (error) => {
            if (error?.status === 403) return restrictedPage(res, req.user, { unlinked: true });
            next(error);
          });
        },
        (req, res) => res.sendFile(path.join(projectRoot, file)),
      );
    } else if (/^frontend\/(admin|staff|user)\//.test(file)) {
      const expected = file.split("/")[1];
      app.get(url, (req, res, next) => {
        if (!req.session.userId) return res.sendFile(path.join(projectRoot, file));
        return pageSession(req, res, next);
      }, (req, res) => {
        if (workspaceFor(req.user) !== expected
          || (file === "frontend/admin/settings/index.html" && req.user.role !== "superadmin")) {
          return restrictedPage(res, req.user);
        }
        res.set("Cache-Control", "private, no-store").sendFile(path.join(projectRoot, file));
      });
    } else {
      app.get(url, (req, res) => res.sendFile(path.join(projectRoot, file)));
    }
  }
  app.get(["/set-password", "/reset-password"], (req, res) =>
    res.sendFile(
      path.join(projectRoot, "frontend/login/forgot-password/password.html"),
    ),
  );
  app.use("/api/auth", require("./routes/auth.routes"));
  app.use("/api/admin", require("./routes/admin.routes"));
  app.use("/api/customer", require("./routes/customer.routes"));
  app.use("/api/reports", require("./routes/report.routes"));
  app.use("/api", require("./routes/ui.routes"));
  app.use("/api", require("./routes/erp.routes"));
  app.get("/", (req, res) => res.redirect("/UI-UX/index.html"));
  app.use((req, res) =>
    res.status(404).json({ status: "error", message: "Route not found." }),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    if (status >= 500) console.error("Request failed:", err.code || err.name);
    res.status(status).json({
      status: "error",
      ...(err.field ? { field: err.field } : {}),
      message:
        status >= 500 && !(err instanceof HttpError && err.expose === true)
          ? "The server could not complete the request."
          : err.message,
    });
  });
  return app;
};

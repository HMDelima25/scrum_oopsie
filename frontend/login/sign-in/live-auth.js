(() => {
  function closeDialogOnBackdropClick(dialog) {
    // Only close when the press both started and ended on the backdrop, so
    // drag-selecting text in an input and releasing outside the form keeps it open.
    let pressedBackdrop = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedBackdrop = e.target === dialog;
    });
    dialog.addEventListener("click", (e) => {
      if (pressedBackdrop && e.target === dialog) dialog.close();
      pressedBackdrop = false;
    });
  }

  const $ = (s) => document.querySelector(s);
  const { send } = window.HopeAuthApi;
  function fieldError(input, text) {
    let node = document.getElementById(input.id + "-error");
    if (!node) {
      node = document.createElement("p");
      node.id = input.id + "-error";
      node.className = "auth-inline-error";
      (input.type === "checkbox"
        ? input.closest("label")
        : input
      ).insertAdjacentElement("afterend", node);
    }
    node.setAttribute("aria-live", "polite");
    node.textContent = text;
    input.setAttribute("aria-invalid", String(Boolean(text)));
    input.setAttribute(
      "aria-describedby",
      [
        ...new Set(
          (input.getAttribute("aria-describedby") || "")
            .split(" ")
            .filter(Boolean)
            .concat(node.id),
        ),
      ].join(" "),
    );
    input.closest(".field-group")?.classList.toggle("has-error", Boolean(text));
  }
  function validateInputs(inputs) {
    let first;
    for (const input of inputs) {
      if (input.disabled) continue;
      const name =
        document
          .querySelector('label[for="' + input.id + '"]')
          ?.textContent.trim()
          .toLowerCase() || "this field";
      let notice = "";
      if (input.validity.valueMissing)
        notice =
          input.type === "checkbox"
            ? "Please confirm this information."
            : "Enter your " + name + ".";
      else if (input.validity.typeMismatch)
        notice = "Enter a valid email address.";
      else if (input.validity.patternMismatch)
        notice =
          input.id === "create-username"
            ? "Use 3–32 letters, numbers, dots, underscores or hyphens. Start with a letter."
            : "Enter the six-digit code from your email.";
      else if (!input.validity.valid) notice = input.validationMessage;
      fieldError(input, notice);
      if (notice && !first) first = input;
    }
    first?.focus();
    return !first;
  }
  document
    .querySelectorAll("input, select")
    .forEach((input) =>
      input.addEventListener("input", () => fieldError(input, "")),
    );
  document
    .querySelectorAll("select")
    .forEach((input) =>
      input.addEventListener("change", () => fieldError(input, "")),
    );
  const guides = ["create-password", "recovery-password"].map((id) =>
    HopePasswordGuide.attach($("#" + id)),
  );
  function matchPassword(input, confirmation) {
    confirmation.setCustomValidity(
      confirmation.value && input.value !== confirmation.value
        ? "The passwords do not match."
        : "",
    );
  }
  for (const [passwordId, confirmId] of [
    ["create-password", "confirm-password"],
    ["recovery-password", "recovery-password-confirm"],
  ]) {
    const input = $("#" + passwordId),
      confirmation = $("#" + confirmId);
    const match = () => {
      matchPassword(input, confirmation);
      if (confirmation.value)
        fieldError(confirmation, confirmation.validationMessage);
    };
    input.addEventListener("input", match);
    confirmation.addEventListener("input", match);
  }
  const successDialog = $("#login-success-dialog");
  function signedIn(user) {
    if (user.account_type === "customer") {
      if (user.portal_status === "ready" && user.customer_linked) {
        location.assign("/customer/index.html");
        return;
      }
      $("#login-success-title").textContent =
        user.portal_status === "record_inactive"
          ? "Customer record unavailable"
          : "Customer record linking in progress";
      $("#login-success-description").textContent =
        user.portal_status === "record_inactive"
          ? "Your customer record is inactive. Please contact a HOPE representative for assistance."
          : "Your account is approved and awaiting customer-record linking. Portal access will be available after a HOPE representative links your account.";
      $("#form-message").textContent = "";
      $("#password").value = "";
      successDialog.showModal();
      return;
    }
    const destination =
      user.workspace === "admin"
        ? "/UI-UX/modules/dashboard/index.html"
        : user.workspace === "staff"
          ? "/UI-UX/staff/modules/dashboard/index.html"
          : "/UI-UX/user/dashboard/index.html";
    location.assign(destination);
  }
  $("#login-success-close").onclick = () => successDialog.close();
  $("#login-success-logout").onclick = async () => {
    try {
      await send("logout", {});
      successDialog.close();
    } catch (error) {
      $("#login-success-message").textContent = error.message;
    }
  };
  closeDialogOnBackdropClick(successDialog);
  const recoveryRequested = new URLSearchParams(location.search).get("recovery") === "1";
  if (!recoveryRequested) fetch("/api/auth/me", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((result) => {
      const user = result?.data;
      if (!user) return;
      // Let customers return to sign-in to switch accounts without redirecting.
      if (user.account_type === "customer" && user.portal_status === "ready" && user.customer_linked) return;
      signedIn(user);
    })
    .catch(() => {});
  const form = $("#login-form"),
    email = $("#email"),
    password = $("#password"),
    message = $("#form-message");
  const authMessage = new URLSearchParams(location.search).get("authMessage");
  if (authMessage) {
    fieldError(email, authMessage);
    history.replaceState(null, "", location.pathname);
  }
  password.required = true;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!validateInputs([email, password])) return;
    const b = form.querySelector('[type="submit"]');
    b.disabled = true;
    message.textContent = "Signing in…";
    try {
      const result = await send("login", {
        identifier: email.value,
        password: password.value,
      });
      signedIn(result.data);
    } catch (error) {
      message.textContent = "";
      fieldError(
        error.field === "identifier" ? email : password,
        error.message,
      );
    } finally {
      b.disabled = false;
    }
  };
  $(".visibility-toggle").onclick = (e) => {
    const show = password.type === "password";
    password.type = show ? "text" : "password";
    e.currentTarget.setAttribute("aria-pressed", String(show));
    e.currentTarget.setAttribute(
      "aria-label",
      show ? "Hide password" : "Show password",
    );
  };
  document.querySelector('[name="remember"]').closest("label").hidden = true;
  let googleEnabled = false;
  fetch("/api/auth/methods")
    .then((r) => r.json())
    .then((r) => (googleEnabled = r.data.google))
    .catch(() => {});
  $('[data-provider="Google"]').onclick = () => {
    if (googleEnabled) location.assign("/api/auth/google");
    else fieldError(email, "Google sign-in is awaiting provider configuration.");
  };
  // A new Google email comes back here so the person can choose Customer or Employee.
  if (new URLSearchParams(location.search).get("google") === "choose") {
    history.replaceState(null, "", location.pathname);
    const chooser = $("#google-choose-dialog");
    const options = [...chooser.querySelectorAll("[data-google-type]")];
    const submit = $("#google-choose-submit");
    const note = $("#google-choose-message");
    let chosen = null;
    options.forEach((option) => (option.onclick = () => {
      chosen = option.dataset.googleType;
      options.forEach((other) => {
        other.classList.toggle("is-selected", other === option);
        other.setAttribute("aria-checked", String(other === option));
      });
      submit.disabled = false;
    }));
    $("#google-choose-close").onclick = () => chooser.close();
    $("#google-choose-finish").onclick = () => chooser.close();
    $("#google-choose-form").onsubmit = async (event) => {
      event.preventDefault();
      if (!chosen) return;
      submit.disabled = true;
      note.textContent = "Creating your account…";
      try {
        const result = await send("google/register", { accountType: chosen });
        note.textContent = "";
        $("#google-choose-step").hidden = true;
        $("#google-choose-done").hidden = false;
        $("#google-choose-done-text").textContent = result.message;
      } catch (error) {
        note.textContent = error.message;
        submit.disabled = false;
      }
    };
    fetch("/api/auth/google/pending", { credentials: "same-origin" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message);
        $("#google-choose-email").textContent = result.data.email;
        chooser.showModal();
      })
      .catch((error) => fieldError(email, error.message));
  }
  const create = $("#create-dialog");
  $("#create-account").onclick = () => create.showModal();
  $("#create-close").onclick = () => create.close();
  window.initializeHopeRegistration({ $, matchPassword, validateInputs, fieldError, send });
  const reset = window.initializeHopeRecovery({ $, guides, email, password, matchPassword, validateInputs, fieldError, send });
  for (const d of [create, reset]) closeDialogOnBackdropClick(d);
  if (recoveryRequested) $("#forgot-password").click();
  const highlights = [
    [
      "Built for daily operations",
      "Everything your business needs, connected.",
      "Bring customer records, product pricing, people, sales, payments, and reports together in one clear system.",
    ],
    [
      "Clear access by role",
      "The right tools for every responsibility.",
      "Role-aware navigation keeps each workspace focused while administrators manage access.",
    ],
    [
      "Consistent business records",
      "Move from information to action faster.",
      "Search records, follow histories, complete sales, track payments, and review reports.",
    ],
  ];
  let active = 0;
  let highlightTimer;
  const featurePanel = $(".feature-panel");
  const highlightInterval = 5200;
  function show(i) {
    active = (i + highlights.length) % highlights.length;
    const item = highlights[active];
    $("#feature-kicker").textContent = item[0];
    $("#feature-title").textContent = item[1];
    $("#feature-description").textContent = item[2];
    document.querySelectorAll("[data-slide]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.slide) === active);
      b.setAttribute(
        "aria-selected",
        String(Number(b.dataset.slide) === active),
      );
    });
  }

  function startHighlightTimer() {
    window.clearTimeout(highlightTimer);
    if (document.hidden || featurePanel.matches(":hover, :focus-within")) return;
    highlightTimer = window.setTimeout(() => {
      show(active + 1);
      startHighlightTimer();
    }, highlightInterval);
  }

  function navigateTo(i) {
    show(i);
    startHighlightTimer();
  }

  $("#previous-slide").onclick = () => navigateTo(active - 1);
  $("#next-slide").onclick = () => navigateTo(active + 1);
  document
    .querySelectorAll("[data-slide]")
    .forEach((b) => (b.onclick = () => navigateTo(Number(b.dataset.slide))));

  featurePanel.addEventListener("mouseenter", () => window.clearTimeout(highlightTimer));
  featurePanel.addEventListener("mouseleave", startHighlightTimer);
  featurePanel.addEventListener("focusin", () => window.clearTimeout(highlightTimer));
  featurePanel.addEventListener("focusout", (event) => {
    if (!featurePanel.contains(event.relatedTarget)) startHighlightTimer();
  });
  document.addEventListener("visibilitychange", startHighlightTimer);
  startHighlightTimer();
})();

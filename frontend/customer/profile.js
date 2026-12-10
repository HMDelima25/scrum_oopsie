(() => {
  const account = document.querySelector("#customer-account-panel");
  const security = document.querySelector("#customer-security-panel");
  security.innerHTML = window.HopeProfile.security();
  security.querySelector("[data-profile-logout]").onclick = () => document.querySelector("#portal-signout").click();
  const requested = new URLSearchParams(location.search).get("tab");
  window.HopeProfile.tabs(document.querySelector(".account-tabs"), requested, (tab) => {
    account.hidden = tab !== "account";
    security.hidden = tab !== "security";
    history.replaceState(null, "", "/customer/account.html" + (tab === "security" ? "?tab=security" : ""));
  });
})();

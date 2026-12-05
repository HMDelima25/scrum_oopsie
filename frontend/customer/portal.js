(() => {
  const shell = document.querySelector(".portal-shell");
  const title = document.querySelector("#account-title");
  const status = document.querySelector("#portal-status");
  const message = document.querySelector("#portal-message");
  const signOut = document.querySelector("#portal-signout");

  function redirectToSignIn() {
    location.assign("/UI-UX/index.html?authMessage=Please%20sign%20in%20to%20view%20your%20customer%20portal.");
  }

  fetch("/api/auth/me", { credentials: "same-origin" })
    .then(async (response) => {
      if (response.status === 401) {
        redirectToSignIn();
        return null;
      }
      if (!response.ok) throw new Error("We could not confirm your account. Please try again.");
      return response.json();
    })
    .then((result) => {
      if (!result) return;
      const user = result.data;
      if (user.account_type !== "customer") {
        location.assign("/UI-UX/modules/dashboard/index.html");
        return;
      }
      document.querySelector("#portal-name").textContent = user.name ? `, ${user.name}` : "";
      if (user.customer_linked) {
        title.textContent = "Your customer account is linked";
        status.textContent = "Your account is connected to its customer record. Customer services will be available here as they are introduced.";
      } else {
        title.textContent = "Customer record linking in progress";
        status.textContent = "Your account is approved. A HOPE representative must link it to your customer record before customer information is available.";
      }
    })
    .catch((error) => {
      message.textContent = error.message;
      title.textContent = "Account status unavailable";
      status.textContent = "Please refresh the page to try again.";
    })
    .finally(() => {
      shell.setAttribute("aria-busy", "false");
    });

  signOut.addEventListener("click", async () => {
    signOut.disabled = true;
    try {
      await window.HopeAuthApi.send("logout", {});
      location.assign("/UI-UX/index.html");
    } catch (error) {
      message.textContent = error.message;
      signOut.disabled = false;
    }
  });
})();

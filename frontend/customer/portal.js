(() => {
  const shell = document.querySelector(".portal-shell");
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
      if (!user.customer_linked || user.portal_status !== "ready") {
        location.assign("/UI-UX/index.html");
        return;
      }
      if (shell.dataset.portalPage === "home") {
        document.querySelector("#portal-name").textContent = user.name ? `, ${user.name}` : "";
        document.querySelector("#portal-status").textContent =
          "Your account is linked to an active customer record. You can review your account details from the navigation.";
      } else {
        document.querySelector("#account-name").textContent = user.name || "Not provided";
        document.querySelector("#account-email").textContent = user.email || "Not provided";
        document.querySelector("#account-username").textContent = user.username || "Not provided";
        document.querySelector("#account-link-status").textContent = "Linked";
      }
    })
    .catch((error) => {
      message.textContent = error.message;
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

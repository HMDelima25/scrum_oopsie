(() => {
  const shell = document.querySelector(".portal-shell");
  const title = document.querySelector("#account-title");
  const status = document.querySelector("#portal-status");
  const message = document.querySelector("#portal-message");
  const signOut = document.querySelector("#portal-signout");
  const message = document.querySelector("#portal-message");
  const signOut = document.querySelector("#portal-signout");
  const profileForm = document.querySelector("#customer-profile-form");
  const profileAddress = document.querySelector("#profile-address");
  const profileAddressError = document.querySelector("#profile-address-error");
  const profileSaveStatus = document.querySelector("#profile-save-status");
  const profileSave = document.querySelector("#profile-save");
  const profileCancel = document.querySelector("#profile-cancel");
  let savedAddress = "";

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
  async function responseData(response) {
    if (response.status === 401) {
      redirectToSignIn();
      return null;
    }
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.message || "We could not complete your request. Please try again.");
    return result.data;
  }

  function showProfileStatus(text, state = "") {
    profileSaveStatus.textContent = text;
    profileSaveStatus.dataset.state = state;
  }

  function clearAddressError() {
    profileAddressError.textContent = "";
    profileAddress.removeAttribute("aria-invalid");
  }

  function setProfileSaving(saving) {
    profileAddress.disabled = saving;
    profileSave.disabled = saving;
    profileCancel.disabled = saving;
  }

  async function loadProfile() {
    const response = await fetch("/api/customer/profile", {
      credentials: "same-origin",
    });
    const profile = await responseData(response);
    if (!profile) return;
    document.querySelector("#profile-custno").textContent = profile.custno;
    document.querySelector("#profile-customer-name").textContent =
      profile.custname || "Not provided";
    document.querySelector("#profile-payterm").textContent =
      profile.payterm || "Not provided";
    profileAddress.value = profile.address || "";
    savedAddress = profileAddress.value;
    profileAddress.disabled = false;
    profileSave.disabled = false;
    profileCancel.disabled = false;
  }

  (async () => {
    try {
      const response = await fetch("/api/auth/me", {
        credentials: "same-origin",
      });
      const user = await responseData(response);
      if (!user) return;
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
      title.textContent = "Account status unavailable";
      status.textContent = "Please refresh the page to try again.";
    })
    .finally(() => {
      shell.setAttribute("aria-busy", "false");
    });
        await loadProfile();
      }
    } catch (error) {
      message.textContent = error.message;
    } finally {
      shell.setAttribute("aria-busy", "false");
    }
  })();

  profileForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearAddressError();
    const address = profileAddress.value.trim();
    if (!address) {
      profileAddressError.textContent = "Please enter your address.";
      profileAddress.setAttribute("aria-invalid", "true");
      profileAddress.focus();
      showProfileStatus("");
      return;
    }
    if (address.length > 50) {
      profileAddressError.textContent = "Address must be 50 characters or fewer.";
      profileAddress.setAttribute("aria-invalid", "true");
      profileAddress.focus();
      showProfileStatus("");
      return;
    }

    setProfileSaving(true);
    showProfileStatus("Saving your changes…");
    try {
      const response = await fetch("/api/customer/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const profile = await responseData(response);
      if (!profile) return;
      profileAddress.value = profile.address;
      savedAddress = profile.address;
      showProfileStatus("Your address has been saved.", "success");
    } catch (error) {
      showProfileStatus(error.message, "error");
    } finally {
      setProfileSaving(false);
    }
  });

  profileCancel?.addEventListener("click", () => {
    profileAddress.value = savedAddress;
    clearAddressError();
    showProfileStatus("");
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

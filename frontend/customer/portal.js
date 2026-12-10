(() => {
  const shell = document.querySelector(".portal-shell");
  const message = document.querySelector("#portal-message");
  const signOut = document.querySelector("#portal-signout");
  const sidebar = document.querySelector("#sidebar");
  const mobileMenu = document.querySelector("#mobile-menu");
  const profileButton = document.querySelector("#profile-button");

  function setMobileOpen(open) {
    sidebar.classList.toggle("is-open", open);
    mobileMenu.setAttribute("aria-expanded", String(open));
    mobileMenu.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  }

  mobileMenu.addEventListener("click", () => setMobileOpen(!sidebar.classList.contains("is-open")));
  document.addEventListener("click", (event) => {
    if (!sidebar.contains(event.target) && !mobileMenu.contains(event.target)) setMobileOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (sidebar.classList.contains("is-open")) {
      setMobileOpen(false);
      mobileMenu.focus();
    }
  });
  const profileForm = document.querySelector("#customer-profile-form");
  const profileAddress = document.querySelector("#profile-address");
  const profileAddressError = document.querySelector("#profile-address-error");
  const profileSaveStatus = document.querySelector("#profile-save-status");
  const profileSave = document.querySelector("#profile-save");
  const profileCancel = document.querySelector("#profile-cancel");
  const profileEdit = document.querySelector("#profile-edit");
  const profileActions = document.querySelector("#profile-actions");
  const profileAddressValue = document.querySelector("#profile-address-value");
  let savedAddress = "";

  function redirectToSignIn() {
    location.assign("/UI-UX/index.html?authMessage=Please%20sign%20in%20to%20view%20your%20customer%20portal.");
  }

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
    if (!profileSaveStatus) return;
    profileSaveStatus.textContent = text;
    profileSaveStatus.dataset.state = state;
  }

  function clearAddressError() {
    if (!profileAddressError || !profileAddress) return;
    profileAddressError.textContent = "";
    profileAddress.removeAttribute("aria-invalid");
  }

  function setProfileSaving(saving) {
    profileAddress.disabled = saving;
    profileSave.disabled = saving;
    profileCancel.disabled = saving;
  }

  function setProfileEditing(editing) {
    profileEdit.hidden = editing;
    profileActions.hidden = !editing;
    profileAddress.hidden = !editing;
    profileAddressValue.hidden = editing;
    profileAddressValue.textContent = savedAddress || "Not provided";
    setProfileSaving(!editing);
    (editing ? profileAddress : profileEdit).focus();
  }

  async function loadProfile() {
    const profile = await responseData(
      await fetch("/api/customer/profile", { credentials: "same-origin" }),
    );
    if (!profile) return;
    document.querySelector("#profile-custno").textContent = profile.custno;
    document.querySelector("#profile-customer-name").textContent = profile.custname || "Not provided";
    document.querySelector("#profile-payterm").textContent = profile.payterm || "Not provided";
    profileAddress.value = profile.address || "";
    savedAddress = profileAddress.value;
    profileAddressValue.textContent = savedAddress || "Not provided";
    profileEdit.disabled = false;
  }

  (async () => {
    try {
      const user = await responseData(
        await fetch("/api/auth/me", { credentials: "same-origin" }),
      );
      if (!user) return;
      if (user.account_type !== "customer") {
        location.assign("/UI-UX/modules/dashboard/index.html");
        return;
      }
      const linked = user.customer_linked && user.portal_status === "ready";
      const name = user.name?.trim() || "Customer";
      profileButton.querySelector(".profile-copy strong").textContent = name;
      profileButton.querySelector(".avatar").textContent = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
      if (shell.dataset.portalPage === "home") {
        document.querySelector("#portal-name").textContent = user.name ? `, ${user.name}` : "";
        document.querySelector("#account-title").textContent = "Welcome to your portal";
        document.querySelector("#portal-status").textContent =
          linked
            ? "Your account is linked to an active customer record. You can review your account details from the navigation."
            : "Your account is approved. Purchases and payments will appear once HOPE links an active customer record.";
      } else if (shell.dataset.portalPage === "account") {
        document.querySelector("#account-name").textContent = user.name || "Not provided";
        document.querySelector("#account-email").textContent = user.email || "Not provided";
        document.querySelector("#account-username").textContent = user.username || "Not provided";
        document.querySelector("#account-link-status").textContent = linked ? "Linked" : "Awaiting an active customer record";
        if (linked) {
          document.querySelector("#linked-customer-details").hidden = false;
          await loadProfile();
        } else {
          profileEdit.hidden = true;
        }
      }
    } catch (error) {
      message.textContent = error.message;
    } finally {
      shell.setAttribute("aria-busy", "false");
    }
  })();

  profileEdit?.addEventListener("click", () => {
    showProfileStatus("");
    setProfileEditing(true);
  });

  profileForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (profileAddress.hidden || profileSave.disabled) return;
    clearAddressError();
    const address = profileAddress.value.trim();
    if (!address || address.length > 50) {
      profileAddressError.textContent = !address
        ? "Please enter your address."
        : "Address must be 50 characters or fewer.";
      profileAddress.setAttribute("aria-invalid", "true");
      profileAddress.focus();
      showProfileStatus("");
      return;
    }
    setProfileSaving(true);
    showProfileStatus("Saving your changes...");
    try {
      const profile = await responseData(
        await fetch("/api/customer/profile", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address }),
        }),
      );
      if (!profile) return;
      profileAddress.value = profile.address;
      savedAddress = profile.address;
      setProfileEditing(false);
      showProfileStatus("Your address has been saved.", "success");
    } catch (error) {
      showProfileStatus(error.message, "error");
    } finally {
      setProfileSaving(profileAddress.hidden);
    }
  });

  profileCancel?.addEventListener("click", () => {
    profileAddress.value = savedAddress;
    clearAddressError();
    showProfileStatus("");
    setProfileEditing(false);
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

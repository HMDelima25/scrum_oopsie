(() => {
  const icons = {
    account: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4 0-7 2-7 4v2h14v-2c0-2-3-4-7-4Z"/>',
    access: '<path d="M12 2 4 5v6c0 5 3.4 8.7 8 11 4.6-2.3 8-6 8-11V5l-8-3Zm-1 14-4-4 1.4-1.4 2.6 2.6 4.6-4.6L17 10l-6 6Z"/>',
    security: '<path d="M7 9V7a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h1Zm2 0h6V7a3 3 0 0 0-6 0v2Zm3 3a2 2 0 0 0-1 3.7V18h2v-2.3a2 2 0 0 0-1-3.7Z"/>',
  };
  function heading(icon, title, actions = "") {
    return `<header class="portal-account-heading"><div class="portal-account-identity"><span class="avatar portal-account-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">${icons[icon]}</svg></span><h2>${title}</h2></div>${actions}</header>`;
  }
  function card(icon, title, body, actions) {
    return `<article class="portal-card portal-account-card"><div class="portal-account-content">${heading(icon, title, actions)}${body}</div></article>`;
  }
  function security() {
    return card("security", "Password and sign-in", `
      <dl class="portal-details">
        <div><dt>Password recovery</dt><dd>Use the verified email address on your account.</dd></div>
      </dl>
      <div class="profile-card-actions">
        <a class="portal-cancel-button" href="/UI-UX/index.html?recovery=1">Reset password</a>
        <button type="button" class="portal-cancel-button" data-profile-logout>Sign out</button>
      </div>`);
  }
  function tabs(tabList, selected, onChange) {
    const buttons = [...tabList.querySelectorAll('[role="tab"]')];
    function select(button, focus) {
      for (const item of buttons) {
        const active = item === button;
        item.setAttribute("aria-selected", String(active));
        item.classList.toggle("is-active", active);
        item.tabIndex = active ? 0 : -1;
      }
      onChange(button.dataset.tab);
      if (focus) button.focus();
    }
    tabList.addEventListener("click", (event) => {
      const button = event.target.closest('[role="tab"]');
      if (buttons.includes(button)) select(button, false);
    });
    tabList.addEventListener("keydown", (event) => {
      const index = buttons.indexOf(event.target);
      const positions = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1};
      if (index < 0 || !(event.key in positions)) return;
      event.preventDefault();
      select(buttons[(positions[event.key] + buttons.length) % buttons.length], true);
    });
    select(buttons.find((button) => button.dataset.tab === selected) || buttons[0], false);
  }
  window.HopeProfile = { card, security, tabs };
})();

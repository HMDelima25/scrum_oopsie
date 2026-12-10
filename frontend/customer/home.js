// Customer home: account snapshot, monthly spending, upcoming installments, recent purchases and picks.
(() => {
  const find = (id) => document.getElementById(id);
  const message = find("portal-message");
  const productImage = window.HopeCustomerProductImage;
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const compact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
  const amount = (value) => money.format(Number(value || 0));
  const termNames = { COD: "Cash on delivery", "30D": "30 days", "45D": "45 days", "60D": "60 days", "90D": "90 days" };
  let today = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  async function request(path) {
    const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
    if (response.status === 401) {
      location.assign("/UI-UX/index.html?authMessage=Please%20sign%20in%20to%20view%20your%20customer%20portal.");
      return null;
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "We could not load your account.");
    return result.data;
  }

  // Dates are calendar days (YYYY-MM-DD); compare them against the server's Manila "today".
  function parseDay(value) {
    const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  }
  function formatDay(value, options = { month: "short", day: "numeric", year: "numeric" }) {
    return new Date(parseDay(value)).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
  }
  function daysUntil(value) {
    const base = today ? parseDay(today) : Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    return Math.round((parseDay(value) - base) / 86400000);
  }
  function countdownText(days) {
    if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
    if (days === 0) return "Due today";
    if (days === 1) return "Due tomorrow";
    return `Due in ${days} days`;
  }
  function productLabel(products) {
    if (typeof products === "string") return products || "Purchase";
    if (!products?.length) return "Purchase";
    const first = products[0].description || products[0].prodcode;
    return products.length > 1 ? `${first} + ${products.length - 1} more` : first;
  }

  function setGreeting() {
    const hour = new Date().getHours();
    find("home-greeting").textContent = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    find("home-today").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  }

  function renderSnapshot(data, profile) {
    const { purchases, paid, open_purchases: open, purchases_count: count } = data.totals;
    const balance = Number(data.outstanding_balance ?? purchases - paid);
    const percent = purchases > 0 ? Math.min(100, Math.round((paid / purchases) * 100)) : 0;

    find("home-ring-value").style.strokeDasharray = `${percent} 100`;
    find("home-ring-percent").textContent = count ? `${percent}%` : "—";
    find("home-ring-caption").textContent = purchases > 0
      ? `${amount(paid)} of ${amount(purchases)} paid to date`
      : "No purchases yet";

    find("home-balance").textContent = count ? amount(balance) : "—";
    find("home-balance-note").textContent = balance > 0
      ? `Across ${open} open purchase${open === 1 ? "" : "s"}`
      : count ? "Every purchase is paid in full" : "No purchases yet";
    find("home-hero-sub").textContent = balance > 0
      ? `You have ${amount(balance)} left to pay across ${open} purchase${open === 1 ? "" : "s"}.`
      : count ? "Everything is paid. Thank you for shopping with HOPE, Inc." : "Your account is ready. Start with a look around the shop.";

    const next = data.next_due;
    const countdown = find("home-due-countdown");
    if (next) {
      const days = daysUntil(next.date);
      find("home-due-amount").textContent = amount(next.amount);
      find("home-due-date").textContent = `${next.estimated ? "Estimated for" : "Due on"} ${formatDay(next.date)}`;
      countdown.textContent = countdownText(days);
      countdown.classList.toggle("is-overdue", days < 0);
      countdown.hidden = false;
    } else {
      find("home-due-amount").textContent = "—";
      find("home-due-date").textContent = "Nothing scheduled";
      countdown.hidden = true;
    }

    find("home-purchase-count").textContent = String(count);
    find("home-open-note").textContent = count ? `${open} open · ${count - open} paid in full` : "No purchases yet";
    find("home-open-bar").style.width = count ? `${((count - open) / count) * 100}%` : "0";

    const term = profile?.payterm ?? data.payterm;
    find("home-payterm").textContent = termNames[term] || term || "Not set";
    find("home-custno").textContent = profile?.custno ? `Customer no. ${profile.custno}` : "";
  }

  // Six recent calendar months; when nothing was bought in that window, the six latest months with purchases.
  function renderMonths(months = []) {
    const chart = find("home-month-chart");
    const note = find("home-chart-note");
    chart.replaceChildren();
    const byMonth = new Map(months.map((entry) => [entry.month, entry]));
    const [year, month] = (today || new Date().toISOString()).slice(0, 7).split("-").map(Number);
    let shown = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(Date.UTC(year, month - 6 + index, 1));
      const key = date.toISOString().slice(0, 7);
      return byMonth.get(key) ?? { month: key, purchases: 0, paid: 0, count: 0 };
    });
    note.textContent = "The last six months, by sale date.";
    if (!shown.some((entry) => entry.count) && months.length) {
      shown = months.slice(-6);
      note.textContent = "No purchases in the last six months. Showing your latest months with purchases.";
    }
    if (!months.length) {
      chart.append(element("p", "home-chart-empty", "Your purchases will chart here once you place an order."));
      note.textContent = "";
      return;
    }
    const peak = Math.max(...shown.map((entry) => Number(entry.purchases)), 1);
    for (const entry of shown) {
      const total = Number(entry.purchases);
      const paid = Math.min(Number(entry.paid), total);
      const label = formatDay(`${entry.month}-01`, { month: "short" });
      const column = element("div", "home-chart-col");
      column.setAttribute("role", "listitem");
      column.setAttribute("aria-label", `${formatDay(`${entry.month}-01`, { month: "long", year: "numeric" })}: ${amount(total)} purchased, ${amount(paid)} paid`);
      const value = element("span", "home-chart-value", total ? compact.format(total) : "—");
      const track = element("div", "home-chart-track");
      const bar = element("div", "home-chart-bar");
      bar.style.height = `${total ? Math.max(4, (total / peak) * 100) : 0}%`;
      const unpaid = element("span", "wallet-chart-unpaid");
      unpaid.style.flexGrow = String(total - paid);
      const paidPart = element("span", "wallet-chart-paid");
      paidPart.style.flexGrow = String(paid);
      bar.append(unpaid, paidPart);
      track.append(bar);
      const name = element("span", "home-chart-label", label);
      name.append(element("small", "", `'${entry.month.slice(2, 4)}`));
      column.append(value, track, name);
      chart.append(column);
    }
  }

  function renderSoon(upcoming = [], plans = []) {
    const list = find("home-soon-list");
    list.replaceChildren();
    for (const payment of upcoming.slice(0, 3)) {
      const days = daysUntil(payment.date);
      const item = element("li", days < 0 ? "is-overdue" : "");
      const link = element("a");
      link.href = "/customer/sale.html?" + new URLSearchParams({ transno: payment.transno });
      link.append(
        element("span", "wallet-timeline-product", productLabel(payment.products)),
        element("span", "wallet-timeline-amount", amount(payment.amount)),
        element("span", "wallet-timeline-meta", `Installment ${payment.installment_no} of ${payment.installments}`),
        element("span", "wallet-timeline-date", `${formatDay(payment.date, { month: "short", day: "numeric" })} · ${countdownText(days)}`),
      );
      item.append(link);
      list.append(item);
    }
    find("home-soon-empty").hidden = upcoming.length > 0;

    const planList = find("home-plans");
    planList.replaceChildren();
    for (const plan of plans.slice(0, 3)) {
      const paidCount = plan.schedule.filter((step) => step.status === "paid").length;
      const share = Number(plan.total) ? (Number(plan.paid) / Number(plan.total)) * 100 : 0;
      const item = element("li");
      const top = element("div", "home-plan-top");
      top.append(element("strong", "", productLabel(plan.products)), element("span", "", `${paidCount} of ${plan.schedule.length} paid`));
      const progress = element("div", "wallet-progress");
      const fill = element("span");
      fill.style.width = `${Math.min(100, share)}%`;
      progress.append(fill);
      item.append(top, progress, element("small", "", `${amount(plan.balance)} left · ${plan.installment_days}-day plan`));
      planList.append(item);
    }
    find("home-plans-wrap").hidden = plans.length === 0;
  }

  function renderRecent(purchases = []) {
    const list = find("home-recent");
    list.replaceChildren();
    if (!purchases.length) {
      const empty = element("div", "wallet-empty");
      const link = element("a", "wallet-tool-button", "Browse the shop");
      link.href = "/customer/shop.html";
      empty.append(element("strong", "", "No purchases yet"), element("p", "", "Orders you place in the shop will show up here."), link);
      list.append(empty);
      return;
    }
    for (const sale of purchases.slice(0, 4)) {
      const card = element("a", "home-recent-card");
      card.href = "/customer/sale.html?" + new URLSearchParams({ transno: sale.transno });
      const first = sale.products?.[0];
      card.append(first && productImage ? productImage(first) : element("span", "shop-image"));
      const body = element("div", "home-recent-body");
      const tags = element("div", "home-recent-tags");
      const open = Number(sale.balance) > 0;
      tags.append(
        element("span", `wallet-pill${sale.payment_mode === "cod" ? " wallet-pill--cod" : ""}`,
          sale.payment_mode === "installment" ? `Installment · ${sale.installment_days}d` : "Cash on delivery"),
      );
      body.append(
        element("strong", "home-recent-name", productLabel(sale.products)),
        element("span", "home-recent-date", `${formatDay(sale.salesdate)} · ${sale.transno}`),
        tags,
      );
      const figures = element("div", "home-recent-figures");
      figures.append(
        element("strong", "", amount(sale.total)),
        element("span", open ? "is-open" : "is-paid", open ? `${amount(sale.balance)} open` : "Paid in full"),
      );
      card.append(body, figures);
      list.append(card);
    }
  }

  // Products bought before come first ("Buy again"), then other shop items fill the row.
  async function renderPicks(purchases = []) {
    const list = find("home-picks");
    const seen = new Set();
    const again = [];
    for (const sale of purchases) {
      for (const product of sale.products || []) {
        if (seen.has(product.prodcode) || again.length >= 4) continue;
        seen.add(product.prodcode);
        again.push(product.prodcode);
      }
    }
    const shop = (await request("/api/customer/shop?limit=24")) || [];
    const byCode = new Map(shop.map((product) => [product.prodcode, product]));
    const bought = await Promise.all(again.map(async (code) =>
      byCode.get(code) ?? (await request(`/api/customer/shop/${encodeURIComponent(code)}`).catch(() => null))));
    const picks = bought.filter(Boolean).map((product) => ({ product, tag: "Buy again" }));
    const fresh = shop.filter((product) => !seen.has(product.prodcode) && product.unitprice != null);
    const offset = fresh.length ? new Date().getDate() % fresh.length : 0;
    for (let index = 0; picks.length < 4 && index < fresh.length; index += 1)
      picks.push({ product: fresh[(offset + index) % fresh.length], tag: "From the shop" });
    find("home-picks-title").textContent = again.length ? "Buy again and more" : "Picked for you";

    list.replaceChildren();
    for (const { product, tag } of picks) {
      const card = element("a", "home-pick-card");
      card.href = "/customer/product.html?" + new URLSearchParams({ code: product.prodcode });
      const info = element("div", "home-pick-info");
      info.append(
        element("span", `home-pick-tag${tag === "Buy again" ? " is-again" : ""}`, tag),
        element("strong", "", product.description || product.prodcode),
        element("span", "shop-price", product.unitprice == null ? "Price unavailable" : amount(product.unitprice)),
      );
      card.append(productImage(product), info);
      list.append(card);
    }
    if (!picks.length) list.append(element("p", "portal-inline-status", "The shop has no products to show right now."));
  }

  setGreeting();
  (async () => {
    try {
      const [wallet, profile] = await Promise.all([
        request("/api/customer/wallet"),
        request("/api/customer/profile").catch(() => null),
      ]);
      if (!wallet) return;
      today = wallet.today || null;
      renderSnapshot(wallet, profile);
      renderMonths(wallet.months);
      renderSoon(wallet.upcoming_payments, wallet.plans);
      renderRecent(wallet.recent_purchases);
      await renderPicks(wallet.recent_purchases);
    } catch (error) {
      message.textContent = error.message;
    }
  })();
})();

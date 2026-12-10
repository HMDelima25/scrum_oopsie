(() => {
  const shell = document.querySelector(".portal-shell");
  if (!["wallet", "sale"].includes(shell.dataset.portalPage)) return;

  const message = document.querySelector("#portal-message");
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  });
  const date = (value) => {
    if (!value) return "Not recorded";
    const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(year, month - 1, day));
  };
  const amount = (value) =>
    value === null || value === undefined ? "Not available" : money.format(Number(value));

  async function getData(url) {
    const response = await fetch(url, { credentials: "same-origin" });
    if (response.status === 401) {
      location.assign("/UI-UX/index.html?authMessage=Please%20sign%20in%20to%20view%20your%20customer%20portal.");
      return null;
    }
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.message || "We could not load this sales information.");
    return result;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const modeText = (sale) => sale.payment_mode === "cod" ? "Cash on delivery"
    : sale.payment_mode === "installment" ? `${sale.installment_days}-day installment` : "";
  const payTerms = { COD: "Cash on delivery", "30D": "30-day installments", "45D": "45-day installments", "60D": "60-day installments", "90D": "90-day installments" };
  // Whole days from the server's "today" (Manila) to a due date; negative means overdue.
  let serverToday = null;
  const daysUntil = (value) => {
    const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
    const base = serverToday ? serverToday.split("-").map(Number) : null;
    const from = base ? Date.UTC(base[0], base[1] - 1, base[2]) : Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    return Math.round((Date.UTC(y, m - 1, d) - from) / 86400000);
  };
  const countdownText = (days) => days < 0 ? `Overdue by ${-days} day${days === -1 ? "" : "s"}`
    : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`;
  const productNames = (sale) => (sale.products || []).map((p) => p.description || p.prodcode).join(", ");

  function downloadCsv(name, header, rows) {
    const cell = (value) => {
      const text = String(value ?? "");
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const csv = [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function getAll(url) {
    const rows = [];
    for (let offset = 0; offset < 5000; offset += 100) {
      const result = await getData(`${url}?limit=100&offset=${offset}`);
      if (!result) return null;
      rows.push(...result.data);
      if (rows.length >= result.count || !result.data.length) break;
    }
    return rows;
  }

  function renderSaleRow(sale) {
    const link = element("a", "portal-sale-row");
    link.href = `/customer/sale.html?transno=${encodeURIComponent(sale.transno)}`;
    const primary = element("span", "portal-sale-primary");
    if (sale.products?.length) {
      const products = element("span", "portal-purchase-products");
      for (const product of sale.products) {
        const row = element("span", "portal-purchase-product");
        row.append(
          window.HopeCustomerProductImage(product),
          element("strong", "", product.description || product.prodcode),
        );
        products.append(row);
      }
      primary.append(products);
    }
    const tags = element("span", "wallet-sale-tags");
    tags.append(element("small", "", `${sale.transno} · ${date(sale.salesdate)}`));
    if (modeText(sale)) tags.append(element("span", "wallet-pill" + (sale.payment_mode === "cod" ? " wallet-pill--cod" : ""), modeText(sale)));
    primary.append(tags);
    const total = element("span", "portal-sale-amount");
    total.append(
      element("small", "", "Sale total"),
      element("strong", "", amount(sale.total)),
    );
    const balance = element("span", "portal-sale-balance");
    balance.append(
      element("small", "", "Remaining"),
      element("strong", Number(sale.balance) > 0 ? "is-open" : "", amount(sale.balance)),
    );
    link.append(primary, total, balance, element("span", "portal-sale-arrow", "›"));
    return link;
  }

  async function loadSales() {
    const loading = document.querySelector("#sales-loading");
    const empty = document.querySelector("#sales-empty");
    const list = document.querySelector("#sales-list");
    const count = document.querySelector("#sales-count");
    const more = document.querySelector("#sales-load-more");
    const nomatch = document.querySelector("#sales-nomatch");
    const search = document.querySelector("#sales-search");
    const filters = [...document.querySelectorAll("[data-sales-filter]")];
    let sales = [];
    let shown = 50;
    let filter = "all";

    const matches = () => {
      const term = search.value.trim().toLowerCase();
      return sales.filter((sale) => (filter === "all" || (filter === "open") === (Number(sale.balance) > 0))
        && (!term || `${sale.transno} ${productNames(sale)}`.toLowerCase().includes(term)));
    };
    const render = () => {
      const found = matches();
      list.replaceChildren(...found.slice(0, shown).map(renderSaleRow));
      nomatch.hidden = !sales.length || found.length > 0;
      more.hidden = found.length <= shown;
    };
    search.addEventListener("input", () => { shown = 50; render(); });
    filters.forEach((button) => button.addEventListener("click", () => {
      filter = button.dataset.salesFilter;
      filters.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
      shown = 50;
      render();
    }));
    more.addEventListener("click", () => { shown += 50; render(); });
    document.querySelector("#sales-export").addEventListener("click", () => downloadCsv("hope-purchases.csv",
      ["Sale", "Date", "Products", "Payment", "Total", "Paid", "Balance"],
      matches().map((sale) => [sale.transno, String(sale.salesdate).slice(0, 10), productNames(sale), modeText(sale),
        sale.total, sale.paid, sale.balance])));

    try {
      const rows = await getAll("/api/customer/sales");
      if (!rows) return;
      sales = rows;
      count.textContent = `${sales.length} ${sales.length === 1 ? "sale" : "sales"}`;
      empty.hidden = sales.length !== 0;
      render();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      loading.hidden = true;
    }
  }

  function renderItem(line) {
    const row = document.createElement("tr");
    const item = element("td", "portal-item-name");
    item.append(
      element("strong", "", line.description || "Product"),
      element("small", "", line.prodcode),
    );
    row.append(
      item,
      element("td", "", String(Number(line.quantity))),
      element("td", "", amount(line.unitprice)),
      element("td", "", amount(line.line_total)),
    );
    return row;
  }

  function renderPayment(payment) {
    const row = document.createElement("tr");
    row.append(
      element("td", "", payment.orno),
      element("td", "", date(payment.paydate)),
      element("td", "", amount(payment.amount)),
    );
    return row;
  }

  function renderCustomerPayment(payment) {
    const row = document.createElement("tr");
    const saleLink = element("a", "portal-payment-sale-link", payment.transno);
    saleLink.href = `/customer/sale.html?transno=${encodeURIComponent(payment.transno)}`;
    const saleCell = document.createElement("td");
    saleCell.append(saleLink);
    row.append(
      element("td", "", payment.orno),
      saleCell,
      element("td", "", date(payment.paydate)),
      element("td", "", amount(payment.amount)),
    );
    return row;
  }

  function renderUpcoming(payment) {
    const days = daysUntil(payment.date);
    const item = element("li", days < 0 ? "is-overdue" : "");
    const link = element("a", "");
    link.href = "/customer/sale.html?" + new URLSearchParams({ transno: payment.transno });
    const installment = payment.installments ? ` · Installment ${payment.installment_no} of ${payment.installments}` : "";
    link.append(
      element("span", "wallet-timeline-product", payment.products || payment.transno),
      element("span", "wallet-timeline-amount", amount(payment.amount)),
      element("span", "wallet-timeline-meta", payment.transno + installment),
      element("span", "wallet-timeline-date", `${payment.estimated ? "Est. " : ""}${date(payment.date)} · ${countdownText(days)}`),
    );
    item.append(link);
    return item;
  }

  async function loadCustomerPayments() {
    const balanceLoading = document.querySelector("#balance-loading");
    const historyLoading = document.querySelector("#payments-loading");
    const list = document.querySelector("#customer-payments");
    const empty = document.querySelector("#payments-empty");
    const table = document.querySelector("#payments-table-wrap");
    const count = document.querySelector("#customer-payments-count");
    const more = document.querySelector("#customer-payments-load-more");
    const nomatch = document.querySelector("#payments-nomatch");
    const search = document.querySelector("#payments-search");
    let payments = [];
    let shown = 50;
    const matches = () => {
      const term = search.value.trim().toLowerCase();
      return payments.filter((payment) => !term || `${payment.orno} ${payment.transno}`.toLowerCase().includes(term));
    };
    const render = () => {
      const found = matches();
      list.replaceChildren(...found.slice(0, shown).map(renderCustomerPayment));
      table.hidden = found.length === 0;
      nomatch.hidden = !payments.length || found.length > 0;
      more.hidden = found.length <= shown;
    };
    search.addEventListener("input", () => { shown = 50; render(); });
    more.addEventListener("click", () => { shown += 50; render(); });
    document.querySelector("#payments-export").addEventListener("click", () => downloadCsv("hope-payments.csv",
      ["Receipt", "Sale", "Payment date", "Amount"],
      matches().map((payment) => [payment.orno, payment.transno, String(payment.paydate).slice(0, 10), payment.amount])));

    // Summary cards and the upcoming schedule come from the wallet summary.
    const status = document.querySelector("#wallet-upcoming-status");
    const upcoming = document.querySelector("#wallet-upcoming-list");
    try {
      const { data } = await getData("/api/customer/wallet") ?? {};
      if (data) {
        serverToday = data.today || null;
        document.querySelector("#customer-outstanding-balance").textContent =
          data.outstanding_balance == null ? "—" : amount(data.outstanding_balance);
        document.querySelector("#bills-paid").textContent = amount(data.totals?.paid ?? 0);
        document.querySelector("#bills-paid-note").textContent = data.totals?.purchases
          ? `${Math.round(100 * data.totals.paid / data.totals.purchases)}% of ${amount(data.totals.purchases)} in purchases` : "No purchases yet";
        const next = data.next_due;
        document.querySelector("#bills-next").textContent = next ? amount(next.amount) : "Nothing due";
        document.querySelector("#bills-next-note").textContent = next ? `${date(next.date)} · ${countdownText(daysUntil(next.date))}` : "You're all caught up.";
        const rows = data.upcoming_payments?.length ? data.upcoming_payments : next ? [next] : [];
        upcoming.replaceChildren(...rows.map(renderUpcoming));
        status.hidden = rows.length > 0;
        status.textContent = data.has_unpaid_sales ? "No due date is available for your open balance." : "No upcoming payments.";
      }
    } catch (error) {
      document.querySelector("#customer-outstanding-balance").textContent = "Unavailable";
      status.textContent = error.message;
    } finally {
      balanceLoading.hidden = true;
    }

    try {
      const rows = await getAll("/api/customer/payments");
      if (!rows) return;
      payments = rows;
      count.textContent = `${payments.length} ${payments.length === 1 ? "payment" : "payments"}`;
      empty.hidden = payments.length !== 0;
      render();
    } finally {
      historyLoading.hidden = true;
    }
  }

  async function loadSale() {
    const loading = document.querySelector("#sale-loading");
    const details = document.querySelector("#sale-details");
    const transno = new URLSearchParams(location.search).get("transno");
    if (!transno) throw new Error("Choose a sale from your sales history.");
    const result = await getData(`/api/customer/sales/${encodeURIComponent(transno)}`);
    const sale = result?.data;
    if (!sale) return;

    document.querySelector("#sale-number").textContent = sale.transno;
    document.querySelector("#sale-date").textContent = date(sale.salesdate);
    document.querySelector("#sale-items").replaceChildren(...sale.items.map(renderItem));
    document.querySelector("#sale-total").textContent = amount(sale.total);
    document.querySelector("#sale-paid").textContent = amount(sale.paid);
    document.querySelector("#sale-balance").textContent = amount(sale.balance);
    document.querySelector("#sale-pricing-note").hidden = !sale.items.some(
      (item) => item.unitprice === null || item.unitprice === undefined,
    );
    document.querySelector("#sale-payments").replaceChildren(
      ...sale.payments.map(renderPayment),
    );
    const hasPayments = sale.payments.length > 0;
    document.querySelector("#payments-empty").hidden = hasPayments;
    document.querySelector("#payments-table-wrap").hidden = !hasPayments;
    details.hidden = false;
    loading.hidden = true;
  }

  function renderSpendChart(purchases) {
    const chart = document.querySelector("#wallet-spend-chart");
    if (!purchases.length) {
      chart.replaceChildren(element("li", "portal-inline-status", "No purchases yet."));
      return;
    }
    const scale = Math.max(1, ...purchases.map((purchase) => Number(purchase.total) || 0));
    chart.replaceChildren(...purchases.map((purchase) => {
      const total = Math.max(0, Number(purchase.total) || 0);
      const unpaid = Math.min(total, Math.max(0, Number(purchase.balance) || 0));
      const row = element("li", "");
      const label = element("div", "wallet-chart-label");
      label.append(element("span", "", `${purchase.transno} · ${date(purchase.salesdate)}`), element("strong", "", amount(total)));
      const track = element("span", "wallet-chart-track");
      track.setAttribute("aria-hidden", "true");
      const paid = element("span", "wallet-chart-paid");
      paid.style.width = `${100 * (total - unpaid) / scale}%`;
      const open = element("span", "wallet-chart-unpaid");
      open.style.width = `${100 * unpaid / scale}%`;
      track.append(paid, open);
      row.append(label, track);
      if (unpaid > 0) row.append(element("span", "wallet-chart-note", `${amount(unpaid)} unpaid`));
      return row;
    }));
  }

  function renderPlan(plan) {
    const card = element("article", "wallet-plan");
    const top = element("div", "wallet-plan-top");
    const products = element("span", "portal-purchase-products");
    for (const product of plan.products || []) {
      const row = element("span", "portal-purchase-product");
      row.append(window.HopeCustomerProductImage(product), element("strong", "", product.description || product.prodcode));
      products.append(row);
    }
    top.append(products, element("span", "wallet-pill", `${plan.installment_days}-day installment`));
    const figures = element("div", "wallet-plan-figures");
    figures.append(element("span", "", `Paid ${amount(plan.paid)} of ${amount(plan.total)}`), element("strong", "", `${amount(plan.balance)} left`));
    const progress = element("div", "wallet-progress");
    const bar = element("span", "");
    bar.style.width = `${Math.min(100, 100 * Number(plan.paid) / Math.max(1, Number(plan.total)))}%`;
    progress.append(bar);
    const schedule = element("ol", "wallet-schedule");
    for (const item of plan.schedule) {
      const label = { paid: "Paid", next: countdownText(daysUntil(item.due_date)), overdue: countdownText(daysUntil(item.due_date)), upcoming: "Upcoming" }[item.status];
      const entry = element("li", "is-" + item.status);
      entry.append(
        element("span", "", `Payment ${item.installment_no} of ${item.installments}`),
        element("strong", "", amount(item.amount)),
        element("small", "", `${date(item.due_date)} · ${label}`),
      );
      schedule.append(entry);
    }
    const link = element("a", "wallet-plan-link", `View sale ${plan.transno}`);
    link.href = "/customer/sale.html?" + new URLSearchParams({ transno: plan.transno });
    card.append(top, figures, progress, schedule, link);
    return card;
  }

  async function loadWalletOverview() {
    const { data } = await getData("/api/customer/wallet") ?? {};
    if (!data) return;
    serverToday = data.today || null;
    const totals = data.totals || { purchases: 0, paid: 0, open_purchases: 0, purchases_count: 0 };
    document.querySelector("#wallet-balance").textContent =
      data.outstanding_balance == null ? "—" : amount(data.outstanding_balance);
    document.querySelector("#wallet-balance-note").textContent = totals.open_purchases
      ? `Across ${totals.open_purchases} open purchase${totals.open_purchases === 1 ? "" : "s"}`
      : totals.purchases_count ? "Every purchase is paid in full" : "No purchases yet";
    const share = totals.purchases > 0 ? Math.min(100, Math.round(100 * totals.paid / totals.purchases)) : 0;
    document.querySelector("#wallet-paid-bar").style.width = `${share}%`;
    document.querySelector("#wallet-paid-label").textContent = totals.purchases > 0 ? `${share}% of all purchases paid` : "No purchases yet";

    const due = data.next_due;
    document.querySelector("#wallet-due").textContent = due
      ? date(due.date) : data.has_unpaid_sales ? "Not available" : "Nothing due";
    document.querySelector("#wallet-due-note").textContent = !due ? "You're all caught up."
      : due.estimated ? `${amount(due.amount)} · Estimated from payment terms`
      : `${amount(due.amount)} · ${due.products || due.transno} · Payment ${due.installment_no} of ${due.installments}`;
    const countdown = document.querySelector("#wallet-countdown");
    countdown.hidden = !due;
    if (due) {
      const days = daysUntil(due.date);
      countdown.textContent = countdownText(days);
      countdown.classList.toggle("is-overdue", days < 0);
    }

    document.querySelector("#wallet-total-purchases").textContent = amount(totals.purchases);
    document.querySelector("#wallet-total-paid").textContent = amount(totals.paid);
    document.querySelector("#wallet-open-count").textContent = String(totals.open_purchases);
    document.querySelector("#wallet-payterm").textContent = payTerms[data.payterm] || data.payterm || "—";

    const plans = data.plans || [];
    document.querySelector("#wallet-plans-count").textContent = `${plans.length} active`;
    const planList = document.querySelector("#wallet-plans");
    if (plans.length) planList.replaceChildren(...plans.map(renderPlan));
    else {
      const emptyPlan = element("div", "wallet-empty");
      const shop = element("a", "wallet-tool-button", "Browse the shop");
      shop.href = "/customer/shop.html";
      emptyPlan.append(element("strong", "", "No active installment plans"),
        element("p", "", "Choose Installment when you order from the shop to pay monthly over 30 to 90 days."), shop);
      planList.replaceChildren(emptyPlan);
    }

    renderSpendChart(data.recent_purchases);
    const soon = data.upcoming_payments?.length ? data.upcoming_payments : due ? [due] : [];
    document.querySelector("#wallet-soon-list").replaceChildren(...soon.slice(0, 3).map(renderUpcoming));
    document.querySelector("#wallet-soon-empty").hidden = soon.length > 0;
    document.querySelector("#wallet-purchases").replaceChildren(
      ...(data.recent_purchases.length ? data.recent_purchases.slice(0, 4).map(renderSaleRow)
        : [element("p", "portal-inline-status", "No purchases yet.")]),
    );
  }

  let load = loadSale;
  if (shell.dataset.portalPage === "wallet") {
    const requested = new URLSearchParams(location.search).get("tab");
    const tab = ["bills", "history"].includes(requested) ? requested : "overview";
    document.querySelector("#wallet-" + tab).hidden = false;
    document.querySelector(`[data-wallet-tab="${tab}"]`).setAttribute("aria-current", "page");
    load = { overview: loadWalletOverview, bills: loadCustomerPayments, history: loadSales }[tab];
  }
  load().catch((error) => {
    message.textContent = error.message;
    document
      .querySelectorAll(
        "#sales-loading, #sale-loading, #payments-loading, #balance-loading",
      )
      .forEach((loading) => {
        loading.hidden = true;
      });
  });
})();

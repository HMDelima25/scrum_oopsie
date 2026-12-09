(() => {
  const shell = document.querySelector(".portal-shell");
  if (!["sales", "sale"].includes(shell.dataset.portalPage)) return;
  if (!["sales", "sale", "payments"].includes(shell.dataset.portalPage)) return;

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

  function renderSaleRow(sale) {
    const link = element("a", "portal-sale-row");
    link.href = `/customer/sale.html?transno=${encodeURIComponent(sale.transno)}`;
    const primary = element("span", "portal-sale-primary");
    primary.append(
      element("strong", "", sale.transno),
      element("small", "", `Sale date · ${date(sale.salesdate)}`),
    );
    const total = element("span", "portal-sale-amount");
    total.append(
      element("small", "", "Sale total"),
      element("strong", "", amount(sale.total)),
    );
    const balance = element("span", "portal-sale-balance");
    balance.append(
      element("small", "", "Remaining"),
      element("strong", "", amount(sale.balance)),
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
    const limit = 50;
    let offset = 0;
    let totalCount = 0;

    async function loadPage(append) {
      loading.hidden = false;
      loading.textContent = append ? "Loading more sales…" : "Loading your sales…";
      more.disabled = true;
      try {
        const result = await getData(`/api/customer/sales?limit=${limit}&offset=${offset}`);
        if (!result) return;
        totalCount = result.count;
        offset += result.data.length;
        count.textContent = `${totalCount} ${totalCount === 1 ? "sale" : "sales"}`;
        empty.hidden = totalCount !== 0;
        if (!append) list.replaceChildren();
        for (const sale of result.data) list.append(renderSaleRow(sale));
        more.hidden = offset >= totalCount;
      } finally {
        loading.hidden = true;
        more.disabled = false;
      }
    }

    more.addEventListener("click", async () => {
      message.textContent = "";
      try {
        await loadPage(true);
      } catch (error) {
        message.textContent = error.message;
      }
    });

    try {
      await loadPage(false);
    } catch (error) {
      message.textContent = error.message;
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

  async function loadCustomerPayments() {
    const balanceLoading = document.querySelector("#balance-loading");
    const historyLoading = document.querySelector("#payments-loading");
    const balanceAmount = document.querySelector("#customer-outstanding-balance");
    const list = document.querySelector("#customer-payments");
    const empty = document.querySelector("#payments-empty");
    const table = document.querySelector("#payments-table-wrap");
    const count = document.querySelector("#customer-payments-count");
    const more = document.querySelector("#customer-payments-load-more");
    const limit = 50;
    let offset = 0;
    let totalCount = 0;

    async function loadPage(append) {
      historyLoading.hidden = false;
      historyLoading.textContent = append
        ? "Loading more payments…"
        : "Loading your recorded payments…";
      more.disabled = true;
      try {
        const result = await getData(
          `/api/customer/payments?limit=${limit}&offset=${offset}`,
        );
        if (!result) return;
        totalCount = result.count;
        offset += result.data.length;
        count.textContent = `${totalCount} ${totalCount === 1 ? "payment" : "payments"}`;
        empty.hidden = totalCount !== 0;
        table.hidden = totalCount === 0;
        if (!append) list.replaceChildren();
        for (const payment of result.data)
          list.append(renderCustomerPayment(payment));
        more.hidden = offset >= totalCount;
      } finally {
        historyLoading.hidden = true;
        more.disabled = false;
      }
    }

    more.addEventListener("click", async () => {
      message.textContent = "";
      try {
        await loadPage(true);
      } catch (error) {
        message.textContent = error.message;
      }
    });

    let balanceLoaded = false;
    try {
      const result = await getData("/api/customer/balance");
      if (!result) return;
      balanceAmount.textContent = amount(result.data.outstanding_balance);
      balanceLoaded = true;
      await loadPage(false);
    } catch (error) {
      if (!balanceLoaded) balanceAmount.textContent = "Unavailable";
      throw error;
    } finally {
      balanceLoading.hidden = true;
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

  (shell.dataset.portalPage === "sales" ? loadSales() : loadSale()).catch((error) => {
    message.textContent = error.message;
    const loading = document.querySelector("#sales-loading, #sale-loading");
    if (loading) loading.hidden = true;
  const load =
    shell.dataset.portalPage === "sales"
      ? loadSales
      : shell.dataset.portalPage === "payments"
        ? loadCustomerPayments
        : loadSale;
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

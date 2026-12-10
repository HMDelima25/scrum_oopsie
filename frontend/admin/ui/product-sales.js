(() => {
  if (window.hopeProductSalesLoaded) return;
  window.hopeProductSalesLoaded = true;
  const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  const amount = (value) =>
    "$" +
    Number(value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const date = (value) => String(value || "").slice(0, 10) || "Date not recorded";
  const reportData = new WeakMap();
  let refreshTimer;
  let activeRequest;

  function reportMarkup() {
    return `
      <header class="product-sales-heading">
        <div class="product-sales-title">
          <p class="eyebrow">Product performance</p><h2>Sales by product</h2>
          <p class="product-sales-note">Revenue uses the price in effect on each sale date. The current unit price is shown separately.</p>
        </div>
        <div class="product-sales-controls">
          <label class="product-sales-search"><span>Search products</span><input type="search" aria-label="Search products by name or code" placeholder="Product name or code"></label>
          <label class="product-sales-filter"><span>Customer/company</span><select aria-label="Filter by company"><option value="">All companies</option></select></label>
        </div>
      </header>
      <p class="product-sales-status" role="status" aria-live="polite">Loading product sales…</p>
      <p class="product-sales-empty" role="status" aria-live="polite" hidden></p>
      <div class="product-sales-content" hidden>
        <section class="product-sales-cell product-sales-cell--chart" aria-label="Revenue by product">
          <h3 class="product-sales-cell-title">Revenue by product</h3>
          <div class="product-sales-chart" role="list" aria-label="Recorded sales revenue by product"></div>
        </section>
        <section class="product-sales-cell product-sales-cell--table" aria-label="Product details">
          <h3 class="product-sales-cell-title">Product details</h3>
          <div class="table-wrap">
            <table class="product-sales-table">
              <thead><tr><th>Product</th><th>Units sold</th><th>Sales</th><th>Recorded revenue</th><th>Current unit price</th></tr></thead>
              <tbody></tbody>
            </table>
          </div>
        </section>
        <p class="product-sales-missing" hidden></p>
      </div>`;
  }

  function renderChart(chart, products) {
    const highest = Math.max(
      0,
      ...products.map((product) => Number(product.recorded_sales_total) || 0),
    );
    chart.innerHTML = products
      .map((product) => {
        const revenue = Number(product.recorded_sales_total) || 0;
        const width = highest > 0 ? Math.max(0, (revenue / highest) * 100) : 0;
        return `<div class="product-sales-chart-row" role="listitem" aria-label="${escapeHtml(product.description)}: ${escapeHtml(amount(revenue))}">
          <span class="product-sales-chart-label">${escapeHtml(product.description)}</span>
          <span class="product-sales-chart-track" aria-hidden="true"><span class="product-sales-chart-bar" style="width:${width}%"></span></span>
          <span class="product-sales-chart-value">${escapeHtml(amount(revenue))}</span>
        </div>`;
      })
      .join("");
  }

  function renderProducts(root, products) {
    const chart = root.querySelector(".product-sales-chart");
    const body = root.querySelector(".product-sales-table tbody");
    const content = root.querySelector(".product-sales-content");
    const empty = root.querySelector(".product-sales-empty");
    const missing = root.querySelector(".product-sales-missing");
    const expandSales = Boolean(
      root.querySelector(".product-sales-search input").value.trim(),
    );
    if (!products.length) {
      content.hidden = true;
      const searchTerm = root.querySelector(".product-sales-search input").value.trim();
      const allProducts = reportData.get(root)?.products || [];
      empty.textContent =
        searchTerm && allProducts.length
          ? `No products match "${searchTerm}". Search by product name or code.`
          : root.querySelector("select").value
            ? "No recorded sales for this company yet."
            : "No product sales have been recorded yet.";
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    content.hidden = false;
    renderChart(chart, products);
    body.innerHTML = products
      .map((product) => {
        const records = (product.sales || [])
          .map((sale) => {
            const historicalPrice =
              sale.unitprice === null ? "Historical price not recorded" : amount(sale.unitprice);
            const lineTotal =
              sale.line_total === null ? "Value unavailable" : amount(sale.line_total);
            const customer = sale.custname
              ? `${sale.custname} (${sale.custno})`
              : sale.custno || "Customer not recorded";
            const salesperson = sale.salesperson
              ? `${sale.salesperson} (${sale.empno})`
              : sale.empno
                ? `Employee ${sale.empno}`
                : "Salesperson not recorded";
            return `<li class="product-sales-record">
              <strong>${escapeHtml(sale.transno)} · ${escapeHtml(lineTotal)}</strong>
              <span>${escapeHtml(customer)} · ${escapeHtml(date(sale.salesdate))}</span>
              <span>Salesperson: ${escapeHtml(salesperson)}</span>
              <span>${escapeHtml(String(sale.quantity))} × ${escapeHtml(historicalPrice)}</span>
            </li>`;
          })
          .join("");
        const currentPrice =
          product.current_price === null ? "Not available" : amount(product.current_price);
        const effectiveDate = product.current_price_effective_date
          ? `Effective ${date(product.current_price_effective_date)}`
          : "No effective price recorded";
        const summary =
          product.transaction_count === 1
            ? "View 1 recorded sale"
            : `View ${product.transaction_count} recorded sales`;
        return `<tr class="product-sales-summary-row" data-product-code="${escapeHtml(product.prodcode)}">
          <td><div class="product-sales-product"><strong>${escapeHtml(product.description)}</strong><small>${escapeHtml(product.prodcode)}${product.unit ? ` · ${escapeHtml(product.unit)}` : ""}</small>
            <details class="product-sales-details"${expandSales ? " open" : ""}><summary>${summary}</summary><ul class="product-sales-records">${records}</ul></details>
          </div></td>
          <td>${escapeHtml(String(product.units_sold))}</td>
          <td>${escapeHtml(String(product.transaction_count))}</td>
          <td>${escapeHtml(amount(product.recorded_sales_total))}</td>
          <td><div class="product-sales-current">${escapeHtml(currentPrice)}<small>${escapeHtml(effectiveDate)}</small></div></td>
        </tr>`;
      })
      .join("");

    const missingCount = products.reduce(
      (total, product) => total + Number(product.missing_price_lines || 0),
      0,
    );
    missing.hidden = missingCount === 0;
    missing.textContent = missingCount
      ? `${missingCount} sale line${missingCount === 1 ? " has" : "s have"} no historical price; recorded revenue excludes ${missingCount === 1 ? "it" : "them"}.`
      : "";
  }

  function renderSearchResults(root) {
    const searchTerm = root
      .querySelector(".product-sales-search input")
      .value.trim()
      .toLocaleLowerCase();
    const products = reportData.get(root)?.products || [];
    const matches = searchTerm
      ? products.filter((product) =>
          `${product.description} ${product.prodcode}`
            .toLocaleLowerCase()
            .includes(searchTerm),
        )
      : products;
    renderProducts(root, matches);
    root.querySelector(".product-sales-status").textContent =
      searchTerm && matches.length
        ? `${matches.length} matching product${matches.length === 1 ? "" : "s"}.`
        : "";
  }

  async function load(root, selection) {
    activeRequest?.abort();
    activeRequest = new AbortController();
    const status = root.querySelector(".product-sales-status");
    const select = root.querySelector("select");
    const search = root.querySelector(".product-sales-search input");
    const content = root.querySelector(".product-sales-content");
    const empty = root.querySelector(".product-sales-empty");
    const query = selection ? `?custno=${encodeURIComponent(selection)}` : "";
    status.textContent = "Loading product sales…";
    status.classList.remove("is-error");
    content.hidden = true;
    empty.hidden = true;
    select.disabled = true;
    search.disabled = true;
    try {
      const response = await fetch(`/api/reports/product-sales${query}`, {
        credentials: "same-origin",
        signal: activeRequest.signal,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Product sales could not be loaded.");
      if (
        !Array.isArray(result.data?.companies) ||
        !Array.isArray(result.data?.products)
      )
        throw new Error("Product sales response was incomplete.");
      const { companies, products } = result.data;
      const selectedCompany = selection || "";
      select.replaceChildren(new Option("All companies", ""));
      for (const company of companies) {
        const option = new Option(
          `${company.custname || company.custno} (${company.custno})`,
          company.custno,
        );
        select.add(option);
      }
      select.value = companies.some((company) => company.custno === selectedCompany)
        ? selectedCompany
        : "";
      reportData.set(root, { products });
      renderSearchResults(root);
      select.disabled = false;
      search.disabled = false;
    } catch (error) {
      if (error.name === "AbortError") return;
      content.hidden = true;
      empty.hidden = true;
      status.textContent = error.message || "Product sales could not be loaded.";
      status.classList.add("is-error");
      select.disabled = false;
      search.disabled = false;
    }
  }

  // Compact mode (Sales page): net sales card + product bars that follow the sales table.
  function compactMarkup() {
    return `
      <div class="product-sales-compact">
        <article class="metric-card metric-card--dark product-sales-net" aria-label="Net sales">
          <div class="card-heading"><span class="card-icon" aria-hidden="true">↗</span><span>Net sales</span></div>
          <strong class="product-sales-net-total">$0.00</strong>
          <p class="product-sales-net-note">Loading sales…</p>
          <div class="mini-bars product-sales-months" aria-hidden="true"></div>
        </article>
        <section class="panel product-sales-bars" aria-label="Sales by product">
          <p class="eyebrow">Sales by product</p>
          <p class="product-sales-status" role="status" aria-live="polite">Loading product sales…</p>
          <div class="product-sales-chart" role="list" aria-label="Recorded sales revenue by product"></div>
        </section>
      </div>`;
  }

  function compactLines(root) {
    const lines = reportData.get(root)?.lines;
    const table = reportData.get(root)?.table;
    if (!lines || !table) return lines;
    if (table.view === "sale-details") {
      const keys = new Set(table.rows.map((row) => `${row.transno}|${row.prodcode}`));
      return lines.filter((line) => keys.has(`${line.transno}|${line.prodcode}`));
    }
    const transactions = new Set(table.rows.map((row) => row.transno));
    return lines.filter((line) => transactions.has(line.transno));
  }

  function renderCompact(root) {
    const lines = compactLines(root);
    if (!lines) return;
    const status = root.querySelector(".product-sales-status");
    const byProduct = new Map();
    const byMonth = new Map();
    const transactions = new Set();
    let cents = 0;
    for (const line of lines) {
      const value = Math.round(Number(line.line_total || 0) * 100);
      cents += value;
      transactions.add(line.transno);
      const product = byProduct.get(line.prodcode) || { description: line.description, cents: 0 };
      product.cents += value;
      byProduct.set(line.prodcode, product);
      const month = String(line.salesdate || "").slice(0, 7);
      if (month) byMonth.set(month, (byMonth.get(month) || 0) + value);
    }
    root.querySelector(".product-sales-net-total").textContent = amount(cents / 100);
    root.querySelector(".product-sales-net-note").textContent =
      `${transactions.size} saved sales transaction${transactions.size === 1 ? "" : "s"}`;
    const months = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-6);
    const peak = Math.max(1, ...months.map(([, value]) => value));
    root.querySelector(".product-sales-months").innerHTML = months
      .map(([, value]) => `<i style="--h:${Math.max(12, Math.round((value / peak) * 100))}%"></i>`)
      .join("");
    const products = [...byProduct.entries()]
      .map(([prodcode, product]) => ({
        prodcode,
        description: product.description,
        recorded_sales_total: product.cents / 100,
      }))
      .sort((a, b) => b.recorded_sales_total - a.recorded_sales_total || a.description.localeCompare(b.description));
    renderChart(root.querySelector(".product-sales-chart"), products);
    status.classList.remove("is-error");
    status.textContent = products.length ? "" : "No product sales match the table.";
  }

  async function loadCompact(root) {
    activeRequest?.abort();
    activeRequest = new AbortController();
    const status = root.querySelector(".product-sales-status");
    try {
      const response = await fetch("/api/reports/product-sales", {
        credentials: "same-origin",
        signal: activeRequest.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Product sales could not be loaded.");
      if (!Array.isArray(result.data?.products)) throw new Error("Product sales response was incomplete.");
      const lines = result.data.products.flatMap((product) =>
        (product.sales || []).map((sale) => ({
          ...sale,
          prodcode: product.prodcode,
          description: product.description,
        })),
      );
      reportData.set(root, { ...reportData.get(root), lines });
      renderCompact(root);
    } catch (error) {
      if (error.name === "AbortError") return;
      status.textContent = error.message || "Product sales could not be loaded.";
      status.classList.add("is-error");
    }
  }

  function mountCompact(root) {
    // Two separate cells (net sales card, bar chart) instead of one shared panel.
    root.classList.remove("panel");
    root.classList.add("product-sales-report-panel", "product-sales-report-panel--compact");
    root.innerHTML = compactMarkup();
    if (window.hopeSalesRows) reportData.set(root, { table: window.hopeSalesRows });
    const onRows = (event) => {
      if (!root.isConnected) return;
      reportData.set(root, { ...reportData.get(root), table: event.detail });
      renderCompact(root);
    };
    const onVisible = () => {
      if (!document.hidden && root.isConnected) loadCompact(root);
    };
    const onChanged = () => {
      if (root.isConnected) loadCompact(root);
    };
    document.addEventListener("hope:sales-rows", onRows);
    document.addEventListener("hope:sales-changed", onChanged);
    document.addEventListener("visibilitychange", onVisible);
    loadCompact(root);
    refreshTimer = setInterval(() => {
      if (!document.hidden) loadCompact(root);
    }, 30000);
    document.addEventListener(
      "hope:leave",
      () => {
        clearInterval(refreshTimer);
        activeRequest?.abort();
        document.removeEventListener("hope:sales-rows", onRows);
        document.removeEventListener("hope:sales-changed", onChanged);
        document.removeEventListener("visibilitychange", onVisible);
      },
      { once: true },
    );
  }

  function mount(root) {
    if (root.dataset.productSalesInitialized) return;
    root.dataset.productSalesInitialized = "true";
    if (root.dataset.productSalesReport === "compact") return mountCompact(root);
    root.classList.add("panel", "product-sales-report-panel");
    root.innerHTML = reportMarkup();
    const select = root.querySelector("select");
    const search = root.querySelector(".product-sales-search input");
    select.addEventListener("change", () => load(root, select.value));
    search.addEventListener("input", () => renderSearchResults(root));
    load(root, "");
    refreshTimer = setInterval(() => {
      if (!document.hidden) load(root, select.value);
    }, 30000);
    document.addEventListener(
      "hope:leave",
      () => {
        clearInterval(refreshTimer);
        activeRequest?.abort();
      },
      { once: true },
    );
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) load(root, select.value);
    });
  }

  function mountReports() {
    document.querySelectorAll("[data-product-sales-report]").forEach(mount);
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", mountReports, { once: true });
  else mountReports();
  document.addEventListener("hope:ready", mountReports);
})();

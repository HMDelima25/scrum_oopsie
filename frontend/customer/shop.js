(() => {
  const find = (id) => document.getElementById(id);
  const message = find("portal-message");
  const grid = find("shop-grid");
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const priceText = (price) => price == null ? "Price unavailable" : money.format(Number(price));

  async function request(path, options) {
    const response = await fetch("/api/customer/shop" + path, {
      cache: "no-store", signal: AbortSignal.timeout(15000), ...options,
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.message || "Shop is unavailable."), { status: response.status });
    return result;
  }

  function element(tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  const productImage = window.HopeCustomerProductImage;

  function productCard(product) {
    const card = element("a", "", "shop-card");
    const name = product.description || product.prodcode;
    card.href = "/customer/product.html?" + new URLSearchParams({ code: product.prodcode });
    const info = element("div", "", "shop-card-info");
    const footer = element("div", "", "shop-card-footer");
    footer.append(element("p", priceText(product.unitprice), "shop-price"), element("span", "View", "shop-card-view"));
    info.append(
      element("h2", name),
      element("p", product.unit ? `${product.prodcode} · ${product.unit}` : product.prodcode, "shop-card-meta"),
      footer,
    );
    card.append(productImage(product), info);
    return card;
  }

  function refreshWhenVisible(load) {
    const refresh = () => {
      if (!document.hidden) load().catch((error) => { message.textContent = error.message; });
    };
    refresh();
    setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
  }

  if (grid) {
    const sentinel = find("shop-sentinel");
    const indicator = find("shop-loading");
    const pageSize = 24;
    let shown = pageSize;
    let loading = false;
    let hasMore = false;
    let previousProducts;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || loading || !hasMore) return;
      shown += pageSize;
      load().catch((error) => {
        shown -= pageSize;
        message.textContent = error.message;
      });
    }, { root: grid.closest(".portal-page"), rootMargin: "0px 0px 240px 0px" });

    async function load() {
      if (loading) return;
      loading = true;
      indicator.hidden = false;
      observer.unobserve(sentinel);
      try {
        const products = [];
        for (let offset = 0; offset < shown; offset += pageSize) {
          const result = await request("?" + new URLSearchParams({ limit: pageSize, offset }));
          products.push(...result.data);
          hasMore = products.length < result.count && result.data.length === pageSize;
          if (!hasMore) break;
        }
        message.textContent = products.length ? "" : "No products are available.";
        find("shop-count").textContent = products.length ? `${hasMore ? products.length + "+" : products.length} product${products.length === 1 ? "" : "s"}` : "";
        const snapshot = JSON.stringify(products);
        if (snapshot !== previousProducts) {
          const focusedLink = grid.contains(document.activeElement) ? document.activeElement.href : null;
          const cards = products.map(productCard);
          grid.replaceChildren(...cards);
          if (focusedLink) cards.find((card) => card.href === focusedLink)?.focus();
          previousProducts = snapshot;
        }
        if (hasMore) observer.observe(sentinel);
      } finally {
        loading = false;
        indicator.hidden = true;
      }
    }
    refreshWhenVisible(load);
    return;
  }

  const code = new URLSearchParams(location.search).get("code");
  if (!code) {
    message.textContent = "Choose a product from Shop.";
    return;
  }
  const path = "/" + encodeURIComponent(code);
  const dialog = find("shop-order");
  const buy = find("shop-buy");
  const quantity = find("order-quantity");
  const submit = find("order-submit");
  const cancel = find("order-cancel");
  const notice = find("order-message");
  const confirmation = find("order-confirmation");
  let product;
  let quote;
  let pending;
  let renderedProduct;
  let checkoutEnabled = false;
  const term = find("order-term");
  const modeInputs = [...dialog.querySelectorAll('[name="payment_mode"]')];
  const paymentMode = () => modeInputs.find((input) => input.checked)?.value ?? "cod";
  const dateText = (value) => value.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  // Same schedule the server keeps: a payment every 30 days, the last on the final day of the term.
  function schedule(total) {
    if (paymentMode() !== "installment") return `Paid in full on delivery: ${money.format(total)}.`;
    const days = Number(term.value), count = Math.ceil(days / 30);
    const cents = Math.round(total * 100), each = Math.round(cents / count);
    return `${count} monthly payment${count === 1 ? "" : "s"}: ` + Array.from({ length: count }, (_, index) => {
      const due = new Date();
      due.setDate(due.getDate() + Math.min(30 * (index + 1), days));
      return `${money.format((index === count - 1 ? cents - each * (count - 1) : each) / 100)} due ${dateText(due)}`;
    }).join(", ") + ".";
  }
  function showTerm() {
    const installment = paymentMode() === "installment";
    term.hidden = find("order-term-label").hidden = !installment;
    updateQuote();
  }
  modeInputs.forEach((input) => input.addEventListener("change", showTerm));
  term.addEventListener("change", updateQuote);
  // The customer's payment terms preset the choice; they can still pick the other one.
  fetch("/api/customer/profile", { credentials: "same-origin" }).then((response) => {
    find("shop-checkout-status").hidden = response.status !== 403;
    return response.ok ? response.json() : null;
  })
    .then((body) => {
      checkoutEnabled = Boolean(body?.data);
      buy.disabled = !checkoutEnabled || product?.unitprice == null;
      const payterm = body?.data?.payterm;
      if (!payterm || pending) return;
      const installment = payterm !== "COD";
      modeInputs.forEach((input) => { input.checked = input.value === (installment ? "installment" : "cod"); });
      if (installment) term.value = String(parseInt(payterm, 10));
      showTerm();
    }).catch(() => {});

  async function loadProduct() {
    product = (await request(path)).data;
    const artworkKey = JSON.stringify([product.prodcode, product.description, product.image_tile, product.model_image]);
    if (renderedProduct !== artworkKey) {
      find("product-image").replaceChildren(productImage(product));
      renderedProduct = artworkKey;
    }
    find("product-code").textContent = product.prodcode;
    find("product-title").textContent = product.description || product.prodcode;
    find("product-crumb").textContent = product.description || product.prodcode;
    find("product-details").textContent = product.unit ? "Unit: " + product.unit : "";
    find("product-price").textContent = priceText(product.unitprice);
    find("shop-product").hidden = false;
    buy.disabled = !checkoutEnabled || product.unitprice == null;
    message.textContent = "";
  }

  function updateQuote() {
    const valid = quantity.validity.valid && quote != null;
    find("order-unit").textContent = priceText(quote);
    const total = valid ? Math.round(quote * 100) * Number(quantity.value) / 100 : null;
    find("order-total").textContent = valid ? money.format(total) : "—";
    find("order-schedule").textContent = valid ? schedule(total) : "";
    submit.disabled = !valid || cancel.disabled;
  }

  buy.addEventListener("click", async () => {
    try {
      await loadProduct();
      if (product.unitprice == null) return;
      quote = Number(product.unitprice);
      find("order-product-image").replaceChildren(productImage(product));
      find("order-product-name").textContent = product.description || product.prodcode;
      quantity.value = pending?.quantity ?? 1;
      notice.textContent = "";
      dialog.showModal();
      updateQuote();
    } catch (error) { message.textContent = error.message; }
  });
  // Whole numbers only: block the decimal, exponent and sign keys, and cut a pasted decimal to its whole number.
  quantity.addEventListener("keydown", (event) => {
    if ([".", ",", "e", "E", "+", "-"].includes(event.key)) event.preventDefault();
  });
  quantity.addEventListener("input", () => {
    if (!/^\d*$/.test(quantity.value)) {
      const whole = Math.trunc(Math.abs(Number(quantity.value)));
      quantity.value = Number.isFinite(whole) && whole > 0 ? String(whole) : "";
    }
    updateQuote();
  });
  // −/+ buttons step the quantity; typing still works.
  dialog.querySelectorAll("[data-step]").forEach((button) => button.addEventListener("click", () => {
    if (quantity.disabled) return;
    const next = Math.min(9999, Math.max(1, Math.round((Number(quantity.value) || 0) + Number(button.dataset.step))));
    quantity.value = String(next);
    updateQuote();
  }));
  cancel.addEventListener("click", () => dialog.close());
  find("order-close").addEventListener("click", () => { if (!cancel.disabled) dialog.close(); });
  dialog.addEventListener("cancel", (event) => { if (cancel.disabled) event.preventDefault(); });

  find("shop-order-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const count = Number(quantity.value);
    const mode = paymentMode();
    const days = mode === "installment" ? Number(term.value) : null;
    if (!pending || pending.quantity !== count || pending.unitPrice !== quote
      || pending.paymentMode !== mode || pending.installmentDays !== days)
      pending = { id: crypto.randomUUID(), quantity: count, unitPrice: quote, paymentMode: mode, installmentDays: days };
    submit.disabled = cancel.disabled = quantity.disabled = term.disabled = true;
    modeInputs.forEach((input) => { input.disabled = true; });
    notice.textContent = "";
    try {
      const { data } = await request(path + "/orders", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pending),
      });
      pending = null;
      dialog.close();
      const sale = element("a", "View sale " + data.transno);
      sale.href = "/customer/sale.html?" + new URLSearchParams({ transno: data.transno });
      const wallet = element("a", "See your next payment");
      wallet.href = "/customer/wallet.html";
      confirmation.replaceChildren(...(data.payment_mode === "installment"
        ? [`Order placed for ${money.format(Number(data.total))} on a ${data.installment_days}-day installment. `, sale, " · ", wallet]
        : [`Order placed and paid in full: ${money.format(Number(data.total))}. `, sale]));
    } catch (error) {
      notice.textContent = error.name === "TimeoutError" || error instanceof TypeError
        ? "Could not confirm the order. Try again with the same quantity to check it safely."
        : error.message;
      if (error.status === 409 && /price changed/i.test(error.message)) {
        pending = null;
        try {
          await loadProduct();
          quote = product.unitprice == null ? null : Number(product.unitprice);
        } catch (refreshError) {
          quote = null;
          notice.textContent = refreshError.message;
        }
      }
    } finally {
      cancel.disabled = quantity.disabled = term.disabled = false;
      modeInputs.forEach((input) => { input.disabled = false; });
      updateQuote();
    }
  });

  refreshWhenVisible(async () => {
    if (!dialog.open) await loadProduct();
  });
})();

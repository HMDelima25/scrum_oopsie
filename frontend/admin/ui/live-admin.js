// Quantity boxes accept whole numbers only: the decimal point, comma, exponent and sign keys are blocked,
// and a pasted decimal such as 1.01 is cut down to its whole number.
document.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.matches("[data-whole-number]")
    && [".", ",", "e", "E", "+", "-"].includes(event.key)) event.preventDefault();
}, true);
document.addEventListener("input", (event) => {
  const box = event.target;
  if (!(box instanceof HTMLInputElement) || !box.matches("[data-whole-number]") || /^\d*$/.test(box.value)) return;
  const whole = Math.trunc(Math.abs(Number(String(box.value).replace(",", "."))));
  box.value = Number.isFinite(whole) && whole > 0 ? String(whole) : "";
}, true);
/* The application reads and writes through the session-authenticated backend.
   No Supabase secret or seeded business rows are shipped to the browser. */
(() => {
  const lifecycle = new AbortController();
  document.addEventListener("hope:leave",()=>{lifecycle.abort();clearInterval(timer);clearTimeout(searchTimer);version++;},{once:true});
  const app = document.querySelector("#app");
  const module = document.body.dataset.module || "dashboard";
  const rowCache=new Map();
  let initialRecords, listAbort, searchTimer, sortField=null, descending=false, groupBy="", extraFilters={}, auxiliaryRows=[], auxiliaryTarget=null, auxiliaryColumns="";
  let schema,
    user,
    view,
    rows = [],
    count = 0,
    page = 0,
    filter = "active",
    query = "",
    timer,
    loading = false,
    queued = false,
    version = 0,
    lastRows = "",
    opener = null,
    lastReportUrl = null,
    restoreKey = null;
  const h = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const singular = (key) =>
    ({
      customers: "customer",
      products: "product",
      prices: "price",
      employees: "employee",
      departments: "department",
      jobs: "job",
      "job-history": "job history entry",
      sales: "sale",
      "sale-details": "sale item",
      payments: "payment",
      users: "user",
    })[key] || key;
  const fieldLabel = (key) =>
    schema.fields[key]?.[0] ||
    {
      is_deleted: "Record status",
      stamp: "Last change",
      current_price: "Current price",
      price_effective_date: "Price effective date",
      total: "Sale total",
      paid: "Paid",
      balance: "Balance",
      name: "Name",
      username: "Username",
      email: "Email",
      role: "Role",
      permission_role: "Permission role",
      permission_count: "Permissions",
      members: "Members",
      archived_at: "Archived at",
      changed_at: "Changed on",
      decided_on: "Decided on",
      decision: "Decision",
      decided_by: "Decided by",
      decided_by_email: "Decided by email",
      change_kind: "Change",
      status: view==="roles"?"Status":"Account status",
    }[key] ||
    key.replaceAll("_", " ");
  const label = (key) => schema?.labels[key] || key;
  const can = (key) =>
    user?.role === "superadmin" ||
    (user?.rights?.[key.split(".")[0] + ".view"] === true &&
      user?.rights?.[key] === true);
  const fieldVisible = (field) => field !== "outstanding_balance" || can("sales.view");
  const admin = () => ["admin", "superadmin"].includes(user?.role);
  const cfg = () => schema.resources[view];
  const permitted = (operation) =>
    ["users","roles"].includes(view)
      ? admin()
      : cfg() && can(`${cfg().module}.${cfg().actions[operation]}`) && !(view==="sales"&&operation===0&&!can("sales.detailAdd"));
  const rowKey = (row) =>
    ["users","roles"].includes(view)
      ? row.id
      : cfg()
          .pk.map((k) =>
            schema.fields[k]?.[1] === "date"
              ? String(row[k]).slice(0, 10)
              : row[k],
          )
          .join("~");
  const urlFor = (key) =>
    ["users","roles"].includes(view)
      ? `/api/admin/${view}/${encodeURIComponent(key)}`
      : `/api/${view}/${encodeURIComponent(key)}`;
  const money = (value) =>
    value === null || value === undefined
      ? "—"
      : new Intl.NumberFormat("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(Number(value));
  async function request(url, options = {}) {
    let response;
    for(let attempt=0;attempt<2;attempt++)try{response = await fetch(url, {
      credentials: "same-origin",
      signal: lifecycle.signal,
      ...options,
      headers: { "content-type": "application/json", ...options.headers },
    });break;}catch(error){if(lifecycle.signal.aborted||options.signal?.aborted||error.name==="AbortError")throw error;if(attempt||options.method&&options.method!=="GET")throw new Error("Connection interrupted. Automatic updates will retry.");await new Promise(resolve=>setTimeout(resolve,250));}
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.message || "The request failed.");
      error.status = response.status;
      if (response.status === 401) location.assign("/frontend/login/sign-in/index.html");
      throw error;
    }
    return result;
  }
  const send = (url, method, data, row) =>
    request(url, {
      method,
      body: data === undefined ? undefined : JSON.stringify(data),
      headers: row?.updated_at
        ? { "if-match": JSON.stringify(row.updated_at) }
        : {},
    });
  function notice(text, error = false) {
    const el = document.querySelector("#live-status");
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("live-error", error);
  }
  function syncAccess(access){
    if(!access||JSON.stringify([user.role,user.rights])===JSON.stringify([access.role,access.rights]))return false;
    user.role=access.role;user.rights=access.rights;rowCache.clear();
    const template=document.createElement('template');template.innerHTML=window.hopeSidebarTemplate||'';
    const freshNav=template.content.querySelector('.sidebar-nav');if(freshNav)refreshSidebarLinks(freshNav);
    renderTabs();
    const save=document.querySelector('#live-save');if(save&&!permitted(document.querySelector('[data-record-key]')?.dataset.recordKey?1:0)){save.disabled=true;document.querySelector('.live-dialog-notice').textContent='Your permissions changed. This action is no longer available.';}
    const fire=document.querySelector('#live-confirm-fire');if(fire&&(!admin()||!can('hr.empEdit')||!can('hr.empDelete'))){fire.disabled=true;document.querySelector('.live-dialog-notice').textContent='Your permissions changed. Firing this employee is no longer available.';}
    const priceSave=document.querySelector('#live-price-save');if(priceSave&&(!can('products.priceAdd')||!can('products.priceEdit'))){priceSave.disabled=true;document.querySelector('.live-dialog-notice').textContent='Your price permissions changed. Reopen this product before continuing.';}
    return true;
  }
  function allowedViews() {
    return (schema.groups[module] || []).filter((key) => {
      if (key === "reports") return can("reports.view") && Object.values(reportRights).some((right) => can("reports." + right));
      const resource = schema.resources[key];
      return !resource || can(`${resource.module}.${resource.read || "view"}`);
    });
  }

  function refreshSidebarLinks(source) {
    const nav = app.querySelector(".sidebar-nav");
    nav.replaceChildren(...Array.from(source.children, (child) => child.cloneNode(true)));
    const routes = {
      Dashboard: ["dashboard", true], Customers: ["customers", can("customers.view")],
      Products: ["products", can("products.view")], "Human Resources": ["human-resources", can("hr.view")],
      Sales: ["sales", can("sales.view")], Reports: ["reports", can("reports.view") && Object.values(reportRights).some((right) => can("reports." + right))],
      "User Management": ["user-management", admin()],
    };
    const administration = [...nav.querySelectorAll(".nav-section-label")].find((node) => node.textContent.trim() === "ADMINISTRATION");
    const salesLink = nav.querySelector('[aria-label="Sales"]');
    if (routes.Reports[1] && salesLink && administration && !nav.querySelector('[aria-label="Reports"]')) {
      const link = salesLink.cloneNode(true);
      link.setAttribute("aria-label", "Reports");
      link.dataset.page = "Reports";
      link.querySelector("span").textContent = "Reports";
      administration.before(link);
    }
    nav.querySelectorAll("a").forEach((link) => {
      const [key, allowed] = routes[link.getAttribute("aria-label")] || [];
      if (!allowed) { link.remove(); return; }
      link.href = `../${key}/index.html`;
      link.classList.toggle("is-active", key === module);
      if (key === module) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    for (const heading of nav.querySelectorAll(".nav-section-label")) {
      if (!heading.nextElementSibling?.matches("a")) heading.remove();
    }
  }

  function showNoPermission(){
    const content = document.querySelector("#live-content");
    const tools = content.querySelector(".live-tools-host");
    if (tools) content.before(tools);
    for(const id of ['#live-toolbar','#live-filters','#live-add','[data-product-sales-report]']) document.querySelector(id)?.setAttribute('hidden','');
    app.querySelector("#live-dialog")?.close();
    renderTabs();
    document.querySelector('#live-status').textContent='';
    const dashboard = document.body.dataset.workspace === "staff" ? "/UI-UX/staff/modules/dashboard/index.html" : "/UI-UX/modules/dashboard/index.html";
    document.querySelector('#live-content').innerHTML=`<article class="panel live-no-permission" role="note">
      <div class="live-permission-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></svg></div>
      <p class="eyebrow">Restricted access</p><h2>You don&#39;t have permission to view this</h2>
      <p>Your role doesn’t include access to this section. Contact an administrator if you need it for your work.</p>
      <a class="live-permission-back" href="${dashboard}">Back to dashboard</a>
    </article>`;
  }
  function renderTabs(){
    const views=allowedViews();
    const tabs=document.querySelector('#live-tabs');
    tabs.hidden=!views.length;
    tabs.innerHTML=views.map(key=>`<button type="button" role="tab" data-view="${key}" aria-selected="${key===view}" class="${key===view?'is-active':''}">${h(label(key))}</button>`).join('');
  }
  const toolIcon=(name)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({filter:'<path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z"/>',sort:'<path d="M4 7h15M4 12h11M4 17h7"/>',asc:'<path d="m7 9 4-4 4 4M11 5v14M17 14h3M17 18h2"/>',desc:'<path d="m7 15 4 4 4-4M11 19V5M17 6h2M17 10h3"/>',group:'<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',reset:'<path d="M4 10a8 8 0 1 1 1 8M4 10V4M4 10h6"/>'})[name]}</svg>`;
  function updateFilterIcon(){const n=Object.values(extraFilters).filter(Boolean).length;const button=document.querySelector('#live-filter-toggle');button.innerHTML=toolIcon('filter')+(n?`<span class="live-tool-count" aria-hidden="true">${n}</span>`:'');button.setAttribute('aria-label',n?`Filter records (${n} active)`:'Filter records');button.title=n?`Filters: ${n} active`:'Filter records';button.classList.toggle('is-active',n>0);}
  function toggleTool(id,trigger){const panel=document.querySelector(id),open=panel.hidden;closeTools();panel.hidden=!open;document.querySelector(trigger).setAttribute('aria-expanded',String(open));if(open)panel.querySelector('input,select')?.focus();}
  function closeTools(returnFocus=false){for(const [panel,trigger]of [['#live-filters','#live-filter-toggle'],['#live-sort-panel','#live-sort-toggle'],['#live-group-panel','#live-group-toggle']]){if(returnFocus&&!document.querySelector(panel).hidden)document.querySelector(trigger).focus();document.querySelector(panel).hidden=true;document.querySelector(trigger).setAttribute('aria-expanded','false');}}
  async function shell() {
    const presentation = ({"customers":{"eyebrow":"Customer management","description":"Manage customer records, addresses, and payment terms."},"products":{"eyebrow":"Product management","description":"Maintain the product catalog and open each product's price history."},"human-resources":{"eyebrow":"People and organization","description":"Review employee records and open job history without exposing it in navigation."},"sales":{"eyebrow":"Sales management","description":"Review transaction headers and open their detail lines and payments."},"reports":{"eyebrow":"Reporting and analytics","description":"Run the business reports permitted for this workspace."},"user-management":{"eyebrow":"Administration","description":"Review users and arrange permission-based roles."}})[module] || {eyebrow:document.body.dataset.workspace==="staff"?"Staff workspace":"Administrator workspace",description:""};
    // Keep the sidebar markup only when it really is the sidebar: an error page (for example while
    // the server restarts) must not be cached, or every later page switch would break.
    let originalSidebar = window.hopeSidebarTemplate;
    if (!originalSidebar?.includes('id="sidebar"')) {
      const response = await fetch("/frontend/shared/sidebar/original-sidebar.html",{signal:lifecycle.signal,cache:"no-cache"});
      const markup = response.ok ? await response.text() : "";
      originalSidebar = markup.includes('id="sidebar"') ? markup : "";
      if (originalSidebar) window.hopeSidebarTemplate = originalSidebar;
      else if (!app.querySelector("#sidebar")) throw new Error("The navigation could not be loaded. Refresh the page to try again.");
    }
    if(lifecycle.signal.aborted)return;
    const template=document.createElement("template");
    template.innerHTML = `${originalSidebar}<section class="workspace module-workspace"><header class="topbar module-topbar"><div><p class="eyebrow">${h(presentation.eyebrow)}</p><h1>${h(module === "dashboard" ? "Dashboard" : module === "human-resources" ? "Human Resources" : module === "user-management" ? "User Management" : module === "administrator" ? "Administration" : label(module))}</h1><p class="subtitle">${h(presentation.description)}</p></div><div class="module-topbar-actions"><button id="live-menu" class="icon-button mobile-menu" type="button" aria-label="Open navigation" aria-expanded="false"><span></span><span></span></button><button id="live-add" class="module-primary" type="button" hidden>Add record</button></div></header><div class="entity-tabs" id="live-tabs" role="tablist" aria-label="Views"></div><div class="live-tools-host"><div class="module-toolbar" id="live-toolbar"><label class="live-filter">Records<select id="live-filter"><option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option></select></label><div class="live-tool-icons"><button type="button" class="live-tool-icon" id="live-filter-toggle" aria-label="Filter records" title="Filter records" aria-expanded="false" aria-controls="live-filters">${toolIcon('filter')}</button><button type="button" class="live-tool-icon" id="live-sort-toggle" aria-label="Choose sort column" title="Sort by" aria-expanded="false" aria-controls="live-sort-panel">${toolIcon('sort')}</button><button type="button" class="live-tool-icon" id="live-sort-order" aria-label="Sort order: ascending" title="Ascending">${toolIcon('asc')}</button><button type="button" class="live-tool-icon" id="live-group-toggle" aria-label="Group records" title="Group by" aria-expanded="false" aria-controls="live-group-panel">${toolIcon('group')}</button></div><label class="module-search"><span class="sr-only">Search records</span><input id="live-search" type="search" placeholder="Search records" aria-label="Search records"></label></div><div id="live-filters" class="live-table-filters live-tool-panel" hidden aria-label="Table filters"></div><div id="live-sort-panel" class="live-tool-panel live-sort-panel" hidden><label class="field"><span>Sort by</span><select id="live-sort-field" aria-label="Sort column"></select></label></div><div id="live-group-panel" class="live-tool-panel live-group-panel" hidden><label class="field"><span>Group by</span><select id="live-group-field" aria-label="Group by column"><option value="">No grouping</option></select></label></div></div><p id="live-status" role="status" aria-live="polite">Loading records…</p><div id="live-content"></div></section><dialog id="live-dialog" class="record-dialog record-dialog--wide" aria-labelledby="live-dialog-title"></dialog><div id="live-context" class="live-context" role="menu" hidden></div>`;
    const existingSidebar=app.querySelector("#sidebar");
    app.querySelectorAll(":scope > :not(#sidebar)").forEach(el=>el.remove());
    if(existingSidebar)template.content.querySelector("#sidebar")?.remove();
    app.append(template.content);
    if(module==="sales"&&can("sales.view")){
      // Title, tabs, then the sales graph, then the table and its tools.
      window.hopeSalesRows=null;
      const report=document.createElement("article");
      report.className="panel product-sales-report-panel";
      report.dataset.productSalesReport="compact";
      document.querySelector("#live-tabs").after(report);
      if(!window.hopeProductSalesLoaded){const script=document.createElement("script");script.src="/frontend/admin/ui/product-sales.js";document.body.append(script);}
    }
    const sidebarSource = document.createElement('template');
    sidebarSource.innerHTML = originalSidebar;
    const sourceNav=sidebarSource.content.querySelector('.sidebar-nav');if(sourceNav)refreshSidebarLinks(sourceNav);
    const expanded=localStorage.getItem("hopeSidebarExpanded")==="true";
    function expand(value){document.querySelector("#sidebar").classList.toggle("is-expanded",value);app.classList.toggle("sidebar-expanded",value);const toggle=document.querySelector("#sidebar-toggle");toggle.setAttribute("aria-expanded",String(value));toggle.setAttribute("aria-label",value?"Collapse navigation":"Expand navigation");localStorage.setItem("hopeSidebarExpanded",String(value));}
    expand(expanded);document.querySelector("#sidebar-toggle").onclick=null;
    document.querySelector("#logout-button").id="live-logout";
    if(document.body.dataset.workspace==="staff"){
      document.querySelector('.brand-title small').textContent='Staff ERP';
      document.querySelector('#profile-button').setAttribute('aria-label','My Profile');
    }
    document.querySelector(".profile-copy strong").textContent=user.name;
    document.querySelector(".profile-copy small").textContent =
      user.workspace === "staff" ? user.permission_role?.name || "Staff" : user.role;
    document.querySelector(".avatar").textContent=user.name.split(/\s+/).map(n=>n[0]).slice(0,2).join("");
    const profilePath = document.body.dataset.workspace === "staff"
      ? "/UI-UX/staff/profile/index.html" : "/UI-UX/modules/profile/index.html";
    document.querySelector("#profile-button").setAttribute("aria-label", "My Profile");
    document.querySelector("#profile-button").onclick = () => location.assign(profilePath);
    app.setAttribute("aria-busy", "false");
    document.querySelector("#live-menu").onclick = (e) => {
      const open = document
        .querySelector("#sidebar")
        .classList.toggle("is-open");
      e.currentTarget.setAttribute("aria-expanded", String(open));
    };
    document.querySelector("#live-logout").onclick = async () => {
      try {
        await send("/api/auth/logout", "POST");
        location.assign("/frontend/login/sign-in/index.html");
      } catch (e) {
        notice(e.message, true);
      }
    };
    document.querySelector("#live-add").onclick = () => view==="roles"?openRoleProfile():openForm();
    document.querySelector("#live-filter").closest("label").hidden = !admin();
    document.querySelector("#live-filter").onchange = (e) => {filter=e.target.value;refreshTable();};
    document.querySelector('#live-filter-toggle').onclick=()=>toggleTool('#live-filters','#live-filter-toggle');
    document.querySelector('#live-sort-toggle').onclick=()=>toggleTool('#live-sort-panel','#live-sort-toggle');
    document.querySelector('#live-group-toggle').onclick=()=>toggleTool('#live-group-panel','#live-group-toggle');
    document.querySelector('#live-group-field').onchange=e=>{groupBy=e.target.value;document.querySelector('#live-group-toggle').classList.toggle('is-active',!!groupBy);document.querySelector('#live-group-toggle').title=groupBy?'Grouped by '+fieldLabel(groupBy):'Group by';closeTools(true);if(rows.length&&(rows.length===count))paintRows();refreshTable();};
    document.addEventListener('click',e=>{if(!e.target.closest('.live-tools-host'))closeTools();},{signal:lifecycle.signal});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeTools(true);},{signal:lifecycle.signal});
    document.querySelector("#live-sort-field").onchange=e=>{sortField=e.target.value;closeTools(true);refreshTable();};
    document.querySelector("#live-sort-order").onclick=()=>{descending=!descending;updateSortButton();refreshTable();};
    document.querySelector("#live-search").oninput = (e) => {
      query = e.target.value;
      clearTimeout(searchTimer);searchTimer=setTimeout(refreshTable,250);
    };
    const views = allowedViews();
    const requestedView=new URLSearchParams(location.search).get("view");
    view = (schema.groups[module] || []).includes(requestedView) ? requestedView : views[0];
    renderTabs();
    document.querySelector("#live-tabs").onclick = (e) => {
      const button = e.target.closest("[data-view]");
      if (!button || !allowedViews().includes(button.dataset.view)) return;
      listAbort?.abort();loading=false;queued=false;version++;
      view = button.dataset.view;sortField=null;descending=false;groupBy="";closeTools();extraFilters={};auxiliaryRows=[];auxiliaryTarget=null;auxiliaryColumns="";
      const report = app.querySelector("[data-product-sales-report]");
      if (report) report.hidden = false;
      page = 0;
      query = "";
      document.querySelector("#live-search").value = "";
      lastRows = "";
      configureTools();
      document.querySelectorAll("[data-view]").forEach((b) => {
        b.classList.toggle("is-active", b === button);
        b.setAttribute("aria-selected", String(b === button));
      });
      load(true);
    };
    configureTools();
    const dialog = document.querySelector("#live-dialog");
    dialog.addEventListener("close", () => {
      dialog.replaceChildren();
      if (opener?.isConnected && !opener.closest("[hidden]")) opener.focus();
      else {
        const target = [...document.querySelectorAll("[data-row]")].find(
          (tr) => tr.dataset.recordKey === restoreKey,
        );
        (target || document.querySelector("#live-search")).focus();
      }
      opener = null;
    });
    document.addEventListener(
      "click",
      () => {const menu=document.querySelector("#live-context");if(menu)menu.hidden=true;},
      {signal:lifecycle.signal},
    );
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        document.querySelector("#live-context").hidden = true;
        document.querySelector("#sidebar").classList.remove("is-open");
      }
    }, {signal:lifecycle.signal});
  }
  function updateSortButton(){const button=document.querySelector('#live-sort-order');button.innerHTML=toolIcon(descending?'desc':'asc');button.setAttribute('aria-label','Sort order: '+(descending?'descending':'ascending'));button.title=descending?'Descending':'Ascending';}
  function tableParams(){const params=new URLSearchParams({status:filter,limit:groupBy?"200":"50",offset:groupBy?"0":String(page*50),sort:sortField||cfg()?.pk[0]||"name",direction:descending?"desc":"asc"});if(query.trim())params.set("q",query.trim());for(const [key,value]of Object.entries(extraFilters))if(value!=="")params.set("f_"+key,value);return params;}
  // Sends every row that matches the table's filter and search (all pages) to the sales graph.
  let salesRowsKey="";
  async function publishSalesRows(endpoint,result,firstPage,signal){
    const url=new URL(endpoint,location.origin);url.searchParams.delete("offset");url.searchParams.delete("limit");
    const key=url.search+"|"+(result.count??"")+"|"+firstPage;
    if(key===salesRowsKey)return;salesRowsKey=key;
    const publishedView=view;
    try{
      const complete=(groupBy||page===0)&&(result.count??result.data.length)<=result.data.length;
      const pageAt=offset=>{url.searchParams.set("limit","200");url.searchParams.set("offset",String(offset));return request(url.pathname+url.search,{signal});};
      const all=complete?result:await window.HopeTableGroups.collectPages(await pageAt(0),pageAt,signal);
      if(salesRowsKey!==key||publishedView!==view)return;
      window.hopeSalesRows={view:publishedView,rows:all.data};document.dispatchEvent(new CustomEvent("hope:sales-rows",{detail:window.hopeSalesRows}));
    }catch(error){if(error.name!=="AbortError")salesRowsKey="";}
  }
  function refreshTable(){
    clearTimeout(searchTimer);page=0;initialRecords=null;
    if(["reports","audit-log","activities","registration-decisions"].includes(view)){paintAuxRows();return;}
    listAbort?.abort();loading=false;queued=false;version++;load(true);
  }
  function filterSpecs(fields=[]){return schema.tableFilters?.[view]||fields.filter(f=>!['new_values','old_values'].includes(f)).map(field=>({field,type:schema.fields[field]?.[1]==="number"||typeof auxiliaryRows.find(r=>r[field]!=null)?.[field]==="number"?"number":schema.fields[field]?.[1]==="date"?"date":"text"}));}
  const filterValueCache=new Map();
  async function fillFilterValues(list,resource,field){
    const key=resource+"|"+field;
    if(!filterValueCache.has(key))filterValueCache.set(key,request(`/api/${resource}/filter-values?field=${encodeURIComponent(field)}`).then(r=>r.data).catch(()=>{filterValueCache.delete(key);return [];}));
    const values=await filterValueCache.get(key);
    if(list.isConnected)list.innerHTML=values.map(v=>`<option value="${h(v.value)}"${v.label?` label="${h(v.label)}"`:""}></option>`).join("");
  }
  function configureTools(auxFields){
    const fields=auxFields?.filter(f=>!["new_values","old_values"].includes(f))|| (view==="users"?["name","username","email","role","status","created_at"]:view==="roles"?["name","description","status","created_at"]:cfg()?[...new Set([...cfg().pk,...(cfg().displayFields||cfg().fields),...(cfg().readFields||[])])].filter(fieldVisible):[]);
    if(!fields.includes(sortField)){sortField=view==="activities"?"logged_in_at":view==="registration-decisions"?"decided_on":view==="users"?"name":fields[0];if(["activities","registration-decisions"].includes(view))descending=true;}
    const select=document.querySelector("#live-sort-field");select.innerHTML=fields.map(f=>`<option value="${h(f)}">${h(fieldLabel(f))}</option>`).join("");if(sortField)select.value=sortField;
    updateSortButton();
    const specs=filterSpecs(fields),panel=document.querySelector("#live-filters");
    const toggle=document.querySelector("#live-filter-toggle");updateFilterIcon();toggle.disabled=!specs.length;
    select.disabled=!fields.length;document.querySelector('#live-sort-toggle').disabled=!fields.length;document.querySelector("#live-sort-order").disabled=!fields.length;
    const groupFields=[...new Set(specs.map(f=>f.field))].filter(f=>fields.includes(f)||f==='employment'&&view==='employees');
    if(groupBy&&!groupFields.includes(groupBy))groupBy='';
    const groupSelect=document.querySelector('#live-group-field');groupSelect.innerHTML='<option value="">No grouping</option>'+groupFields.map(f=>`<option value="${h(f)}">${h(f==='employment'?'Employment':fieldLabel(f))}</option>`).join('');groupSelect.value=groupBy;document.querySelector('#live-group-toggle').disabled=!groupFields.length;document.querySelector('#live-group-toggle').classList.toggle('is-active',!!groupBy);
    if(!specs.length){panel.hidden=true;toggle.setAttribute("aria-expanded","false");}
    panel.dataset.single=String(specs.length===1);
    panel.innerHTML=`<div class="live-tool-panel-heading"><span>Filters</span><button type="button" class="live-tool-icon" id="live-filter-clear" aria-label="Clear filters" title="Clear filters">${toolIcon("reset")}</button></div>`+specs.map(f=>{
      const name=h(f.field),title=h(f.field==="employment"?"Employment":fieldLabel(f.field));
      if(f.type==="select")return `<label class="field"><span>${title}</span><select data-table-filter="${name}"><option value="">All</option>${f.options.map(v=>`<option value="${h(v)}">${h(view==="users"&&f.field==="status"?v[0].toUpperCase()+v.slice(1):v)}</option>`).join("")}</select></label>`;
      if(["date","number"].includes(f.type))return `<fieldset class="live-filter-range"><legend>${title}</legend><label>From<input type="${f.type}" ${f.type==="number"?'step="any"':""} data-table-filter="${name}_from"></label><label>To<input type="${f.type}" ${f.type==="number"?'step="any"':""} data-table-filter="${name}_to"></label></fieldset>`;
      // Type to search, or pick an existing value from the dropdown list.
      const listed=cfg()&&!["users","roles"].includes(view)&&!auxFields;
      return `<label class="field"><span>${title}</span><input data-table-filter="${name}" placeholder="Type or choose..." autocomplete="off"${listed?` list="live-filter-values-${name}"`:""}>${listed?`<datalist id="live-filter-values-${name}"></datalist>`:""}</label>`;
    }).join("");
    panel.querySelectorAll("datalist[id^='live-filter-values-']").forEach(list=>fillFilterValues(list,view,list.id.slice("live-filter-values-".length)));
    const changed=()=>{extraFilters=Object.fromEntries([...panel.querySelectorAll('[data-table-filter]')].map(el=>[el.dataset.tableFilter,el.value]));updateFilterIcon();clearTimeout(searchTimer);searchTimer=setTimeout(refreshTable,250);};
    panel.querySelectorAll('[data-table-filter]').forEach(el=>{el.value=extraFilters[el.dataset.tableFilter]||"";el.oninput=changed;el.onchange=changed;});
    panel.querySelector('#live-filter-clear').onclick=()=>{panel.querySelectorAll('[data-table-filter]').forEach(el=>el.value="");changed();};
    document.querySelector('#live-filter').closest('label').hidden=!admin()||view==='reports'||['audit-log','activities','registration-decisions'].includes(view);
  }
  function showAuxRows(data,target){auxiliaryRows=data;auxiliaryTarget=target;const fields=(view==='activities'?['logged_in_at','name','role','login_date','login_time']:Object.keys(data[0]||{})).filter(f=>!['password_hash','rights'].includes(f));if(auxiliaryColumns!==JSON.stringify(fields)){auxiliaryColumns=JSON.stringify(fields);configureTools(fields);}document.querySelector('#live-toolbar').hidden=false;paintAuxRows();}
  function paintAuxRows(){
    if(!auxiliaryTarget)return;
    const fields=(view==='activities'?['name','role','login_date','login_time']:Object.keys(auxiliaryRows[0]||{})).filter(f=>!['password_hash','rights'].includes(f)&&!(view==='activities'&&f==='logged_in_at'));
    const data=auxiliaryRows.filter(row=>{
      if(query&&!Object.values(row).some(v=>String(v??'').toLowerCase().includes(query.toLowerCase())))return false;
      for(const spec of filterSpecs(fields)){
        const v=extraFilters[spec.field],value=row[spec.field];
        if(v&&(spec.type==='select'?String(value)!==v:!String(value??'').toLowerCase().includes(v.toLowerCase())))return false;
        const from=extraFilters[spec.field+'_from'],to=extraFilters[spec.field+'_to'];
        const comparable=spec.type==='number'?Number(value):String(value??'').slice(0,10);
        if((from||to)&&(value==null||spec.type==='number'&&!Number.isFinite(comparable)))return false;
        if(from&&comparable<(spec.type==='number'?Number(from):from)||to&&comparable>(spec.type==='number'?Number(to):to))return false;
      }return true;
    }).sort((a,b)=>{const av=a[sortField],bv=b[sortField];const order=typeof av==='number'&&typeof bv==='number'?av-bv:String(av??'').localeCompare(String(bv??''),undefined,{numeric:true,sensitivity:'base'});return descending?-order:order;});
    const markup=tableRows(data,fields.length?fields:['result']);document.querySelector(auxiliaryTarget).innerHTML=auxiliaryTarget==='#live-content'?'<article class="panel records-panel">'+markup+'</article>':markup;
  }
  function cell(value, field) {
    if (value === null || value === undefined) return "—";
    if (
      schema.fields[field]?.[1] === "date" ||
      field === "price_effective_date"
    )
      return String(value).slice(0, 10);
    if (typeof value === "object") return JSON.stringify(value);
    if (
      [
        "current_price",
        "unitprice",
        "salary",
        "amount",
        "quantity",
        "total",
        "paid",
        "balance",
        "outstanding_balance",
        "line_total",
        "next_payment_amount",
      ].includes(field)
    )
      return money(value);
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return String(value);
  }
  function recordLink(link, row) {
    const resource=schema.resources[link.resource];
    if(!resource || !can(`${resource.module}.${resource.read || "view"}`))return null;
    const group=Object.keys(schema.groups).find(key=>schema.groups[key].includes(link.resource));
    if(!group)return null;
    const params=new URLSearchParams({view:link.resource});
    if(link.key){if(link.key.some(k=>row[k]===null||row[k]===undefined))return null;params.set("record",link.key.map(k=>schema.fields[k]?.[1]==="date"?String(row[k]).slice(0,10):row[k]).join("~"));}
    else for(const field of link.filter||[]){if(row[field]===null||row[field]===undefined)return null;params.set(field,row[field]);}
    return `../${group}/index.html?${params}`;
  }
  const accountRoleLabel = (row) => row.account_type === "customer" ? "Customer"
    : ({ user: "Staff", admin: "Admin", superadmin: "Superadmin" })[row.role] || row.role;
  function cellMarkup(row, field, inlineActions = false) {
    if (view === "users" && field === "role") return h(accountRoleLabel(row));
    if (view === "users" && field === "status" && row.is_deleted)
      return '<span class="registration-state registration-state--blocked">Archived</span>';
    if(view==='users'&&field==='status'){
      if(inlineActions&&row.status==='pending'&&!row.is_deleted&&user.role==='superadmin'&&row.id!==user.id){
        return '<span class="registration-decisions" role="group" aria-label="Pending registration"><button type="button" class="registration-decision registration-decision--approve" data-registration-decision="approved" data-user-id="'+h(row.id)+'" aria-label="Approve '+h(row.name)+'" title="Approve registration"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></button><button type="button" class="registration-decision registration-decision--disapprove" data-registration-decision="disapproved" data-user-id="'+h(row.id)+'" aria-label="Disapprove '+h(row.name)+'" title="Disapprove registration"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></span>';
      }
      return '<span class="registration-state registration-state--'+h(row.status)+'">'+h({pending:'Pending',approved:'Approved',disapproved:'Disapproved',blocked:'Blocked'}[row.status]||row.status)+'</span>';
    }

    const displayed=field==='permission_role'&&row.role==='superadmin'?'All permissions':view==='employees'&&['jobname','deptname'].includes(field)&&!row[field]?'Unassigned':field==='stamp'&&row.is_deleted?String(row[field]||'').replace(/^DELETE /,view==='employees'&&row.archived_at?'FIRE ':'MAKE INACTIVE '):cell(row[field],field);
    const text=h(field==="is_deleted"?(row[field]?(view==='employees'&&row.archived_at?'Archived':'Inactive'):"Active"):displayed);
    if(row[field]===null||row[field]===undefined)return text;
    const relation=schema.cellLinks?.[view]?.[field];
    const href=relation&&recordLink(relation,row);
    // Long product lists are cut to one line; hovering shows the full list.
    // Money columns are shown in green; everything else is plain text.
    if(["total","paid","balance","current_price","unitprice","amount","outstanding_balance","next_payment_amount"].includes(field)){const inner=href?`<a class="record-action" data-record-link href="${h(href)}" title="Open ${h(label(relation.resource))}">${text}</a>`:text;return `<span class="cell-money">${inner}</span>`;}
    const clipped=view==="sales"&&["products","product_codes"].includes(field);
    if(clipped)return href?`<a class="record-action cell-clip" data-record-link href="${h(href)}" title="${text}">${text}</a>`:`<span class="cell-clip" title="${text}">${text}</span>`;
    return href?`<a class="record-action" data-record-link href="${h(href)}" title="Open ${h(label(relation.resource))}">${text}</a>`:text;
  }
  function bindRecordLinks(root){
    root.querySelectorAll("a[data-record-link]").forEach(link=>{
      link.onclick=event=>{
        event.stopPropagation();
        if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
        event.preventDefault();
        if(link.href===location.href)return;
        const dialog=link.closest("dialog");if(dialog?.open)dialog.close();
        window.HopeNavigation.go(link.href);
      };
      link.onkeydown=event=>event.stopPropagation();
    });
  }
  function tableRows(data, fields, interactive = false) {
    const rowMarkup=({row,index})=>`<tr ${interactive?`data-row="${index}" tabindex="0"`:''} aria-label="Open ${h(row.name||row.custname||row.description||row.transno||row[fields[0]])}">${fields.map(f=>`<td>${cellMarkup(row,f,interactive)}</td>`).join('')}</tr>`;
    const body=groupBy?window.HopeTableGroups.groupRows(data,groupBy,descending).map(group=>`<tr class="live-group-heading"><th scope="rowgroup" colspan="${fields.length}"><span>${h(groupBy==='employment'?'Employment':fieldLabel(groupBy))}: ${h(group.label)}</span><small>${group.entries.length} record${group.entries.length===1?'':'s'}</small></th></tr>${group.entries.map(rowMarkup).join('')}`).join(''):data.map((row,index)=>rowMarkup({row,index})).join('');
    return `<div class="records-scroll"><table class="records-table"><thead><tr>${fields.map(f=>`<th scope="col">${h(fieldLabel(f))}</th>`).join('')}</tr></thead><tbody>${data.length?body:`<tr><td colspan="${fields.length}" class="record-empty">${query?'No matching records.':'No records yet.'}</td></tr>`}</tbody></table></div>`;
  }

  function paintRows() {
    document.body.dataset.view = view;
    if (!cfg() && !["users","roles"].includes(view)) return;
    const filtered = rows;
    const fields =
      view === "roles" ? ["name","description","members","permission_count","status"] : view === "users"
        ? ["name", "username", "email", "role", "status"]
        : [
            ...new Set([
              ...cfg().pk,
              ...(view === "sales" ? ["products", "product_codes"] : []),
              ...(cfg().displayFields||cfg().fields),
              ...(view === "products"
                ? ["current_price", "price_effective_date"]
                : view === "sales"
                  ? ["total", "paid", "balance", "payment_terms", "next_payment_due", "next_payment_amount"]
                  : []),
            ]),
          ].filter(field=>!(document.body.dataset.workspace==='staff'&&view==='employees'&&field==='birthdate')).concat(admin() ? ["is_deleted", "stamp"] : []).filter(fieldVisible);
    document.querySelector("#live-content").innerHTML =
      `<article class="panel records-panel"><div class="records-meta"><strong>${h(label(view))}</strong><span>${count} saved record${count === 1 ? "" : "s"}</span></div>${tableRows(filtered, fields, true)}<footer class="records-footer"><span>${rows.length ? groupBy ? `Grouped view - ${filtered.length} matching records` : `Page ${page + 1} · ${filtered.length} shown` : "No saved records"} · Refreshes automatically</span><div class="record-pages" ${groupBy?"hidden":""}><button type="button" id="live-prev" aria-label="Previous page" ${page === 0 ? "disabled" : ""}>‹</button><button type="button" class="is-active" aria-current="page">${page + 1}</button><button type="button" id="live-next" aria-label="Next page" ${(page + 1) * 50 >= count ? "disabled" : ""}>›</button></div></footer></article>`;
    bindRecordLinks(document.querySelector("#live-content"));
    document.querySelector("#live-prev").onclick = () => {
      page--;
      load(true);
    };
    document.querySelector("#live-next").onclick = () => {
      page++;
      load(true);
    };
    document.querySelectorAll("[data-row]").forEach((tr) => {
      const row = filtered[Number(tr.dataset.row)];
      tr.dataset.recordKey = rowKey(row);
      tr.onclick = () => openRecord(row);
      tr.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          openRecord(row);
        }
        if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
          e.preventDefault();
          context(
            row,
            tr.getBoundingClientRect().left,
            tr.getBoundingClientRect().top,
          );
        }
      };
      tr.oncontextmenu = (e) => {
        e.preventDefault();
        context(row, e.clientX, e.clientY);
      };
    });
    document.querySelectorAll('[data-registration-decision]').forEach(button=>{
      button.onkeydown=event=>event.stopPropagation();
      button.onclick=async event=>{
        event.preventDefault();event.stopPropagation();
        const row=rows.find(row=>row.id===button.dataset.userId);if(!row)return;
        const controls=button.closest('.registration-decisions').querySelectorAll('button');controls.forEach(control=>control.disabled=true);
        if(!await reviewRegistration(row,button.dataset.registrationDecision))controls.forEach(control=>control.disabled=false);
      };
    });
    const add = document.querySelector("#live-add");
    add.hidden = view==="sale-details" ? !(can("sales.add")&&can("sales.detailAdd")) : !permitted(0);
    add.textContent = view==="roles"?"+ Add role":["sales","sale-details"].includes(view)?"+ Add sale":`+ Add ${singular(view)}`;
  }
  async function reviewRegistration(row,decision){
    try{const result=await send('/api/admin/users/'+encodeURIComponent(row.id)+'/review','POST',{decision},row);await load(true);notice(result.notification?.message||'Registration decision saved.',result.notification?.sent===false);return true;}
    catch(error){notice(error.message,true);return false;}
  }
  function context(row, x, y) {
    const menu = document.querySelector("#live-context");
    if(view==="roles"&&!row.system_role){
      menu.innerHTML='<button type="button" role="menuitem" data-role-action="edit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l11-11-4-4L4 16v4Zm9.5-13.5 4 4M14 5l2-2 4 4-2 2"/></svg><span>Edit role</span></button><button type="button" role="menuitem" data-role-action="members" '+(row.status==='inactive'?'disabled title="Activate this role before assigning users"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M8.5 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM18 8v6M15 11h6"/></svg><span>Add users</span></button>';
      menu.querySelector('[data-role-action="edit"]').onclick=()=>{menu.hidden=true;openRoleProfile(row);};
      menu.querySelector('[data-role-action="members"]').onclick=()=>{menu.hidden=true;openRoleMembers(row);};
    }else if(view==="users"){
      const reviewable=row.status==='pending'&&!row.is_deleted&&user.role==='superadmin'&&row.id!==user.id;
      menu.innerHTML=(reviewable?'<button type="button" role="menuitem" data-user-action="approved"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><span>Approve registration</span></button><button type="button" role="menuitem" data-user-action="disapproved"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg><span>Disapprove registration</span></button>':'')+'<button type="button" role="menuitem" data-user-action="edit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l11-11-4-4L4 16v4Zm9.5-13.5 4 4M14 5l2-2 4 4-2 2"/></svg><span>Edit user</span></button>';
      menu.querySelector('[data-user-action="edit"]').onclick = () => { menu.hidden=true; openForm(row); };
      menu.querySelectorAll('[data-user-action="approved"],[data-user-action="disapproved"]').forEach(item=>item.onclick=async()=>{menu.hidden=true;await reviewRegistration(row,item.dataset.userAction);});
    }else{
      menu.innerHTML='<button type="button" role="menuitem"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg><span>Open record</span></button>';
      menu.querySelector("button").onclick = () => openRecord(row);
    }
    menu.style.left = Math.min(x, innerWidth - 190) + "px";
    menu.style.top = Math.min(y, innerHeight - menu.childElementCount*44-12) + "px";
    menu.hidden = false;
    menu.querySelector("button").focus();
  }
  async function load(force = false) {
    if (lifecycle.signal.aborted) return;
    if (loading) {
      if (force) queued = true;
      return;
    }
    if (!force && document.hidden) return;
    loading = true;
    const requestVersion = ++version;
    const requestedView = view;
    try {
      if (module === "dashboard") {
        const result = await request("/api/dashboard");
        document.querySelector("#live-toolbar").hidden = true;
        document.querySelector("#live-add").hidden = true;
        document.querySelector("#live-content").innerHTML =
          `<section class="module-stats">${Object.entries(result.data.counts)
            .map(
              ([k, v]) =>
                `<article class="module-stat"><small>${h(label(k))}</small><strong>${v}</strong><span>Active saved records</span></article>`,
            )
            .join(
              "",
            )}</section><article class="panel live-welcome"><h2>Welcome, ${h(user.name)}</h2><p>Select a module to view or update its records.</p></article>`;
      } else if (view === "reports") {
        if (force) renderReports();
        else if (lastReportUrl) {
          const url = lastReportUrl;
          const result = await request(url);
          if (syncAccess(result.access)) {
            if (allowedViews().includes("reports")) renderReports();
            else showNoPermission();
            return;
          }
          if (lastReportUrl === url) paintReportResults(result.data);
        }
      } else if (view === "settings" || ["audit-log","activities","registration-decisions"].includes(view)) {
        await loadAdministration();
      } else {
        document.querySelector("#live-toolbar").hidden = false;
        const endpoint =
          ["users","roles"].includes(view)
            ? "/api/admin/"+view+"?"+tableParams()+(view==="roles"?"&account_roles=true":"")
            : (()=>{const params=tableParams();const route=new URLSearchParams(location.search);for(const field of schema.listFilters?.[view]||[]){if(route.has(field))params.set(field,route.get(field));}return `/api/${view}?${params}`;})();
        const cached=rowCache.get(endpoint);
        if(force && cached){rows=cached.data;count=cached.count??rows.length;paintRows();notice("Checking for updates…");}
        listAbort=new AbortController();
        const signal=AbortSignal.any([lifecycle.signal,listAbort.signal]);
        let result = initialRecords?.view===view ? initialRecords.result : await request(endpoint,{signal});
        if(groupBy)result=await window.HopeTableGroups.collectPages(result,offset=>{const url=new URL(endpoint,location.origin);url.searchParams.set('offset',String(offset));return request(url.pathname+url.search,{signal});},signal);
        initialRecords=null;
        if(syncAccess(result.access))lastRows="";
        if (!allowedViews().includes(view)) { showNoPermission(); return; }
        rowCache.set(endpoint,result);
        if (requestVersion !== version || requestedView !== view) return;
        rows = result.data;
        count = result.count ?? rows.length;
        if(view==='roles'&&page===0&&filter!=='inactive'){
          const system=(await request('/api/admin/system-roles?account_roles=true')).data.filter(row=>!query||[row.name,row.description].some(v=>v.toLowerCase().includes(query.toLowerCase())));
          rows=[...system,...rows];count+=system.length;
        }
        const next = JSON.stringify(rows);
        if (force || next !== lastRows) {
          lastRows = next;
          paintRows();
        }
        if(module==="sales")publishSalesRows(endpoint,result,next,signal);
      }
      notice(
        "Up to date · " +
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
      );
      const dialog = document.querySelector("#live-dialog");
      if (dialog.open) {
        const fieldset = dialog.querySelector("[data-record-key]");
        const current = rows.find(
          (r) => rowKey(r) === fieldset?.dataset.recordKey,
        );
        if (
          current &&
          fieldset.dataset.recordVersion &&
          current.updated_at !== fieldset.dataset.recordVersion
        ) {
          dialog.querySelector(".live-dialog-notice").textContent =
            "This record changed elsewhere. Your draft is intact; reload the record before saving.";
        }
        await refreshChoices(dialog);
      }
    } catch (error) {
      if(lifecycle.signal.aborted||error.name==="AbortError")return;
      if (view === "reports") {
        if (error.status === 403) {
          try { syncAccess((await request("/api/auth/me")).data); } catch {}
          showNoPermission();
        } else {
          const status = document.querySelector('#live-reports [role="status"]');
          if (status) status.textContent = error.message;
        }
        return;
      }
      if(error.status===401||error.status===403){rowCache.clear();rows=[];document.querySelector("#live-content").replaceChildren();if(error.status===403)try{const latest=(await request('/api/auth/me')).data;syncAccess(latest);document.querySelector('#live-add').hidden=!permitted(0);}catch{}}
      if (error.status === 403) { showNoPermission(); return; }
      notice(error.message, true);
      if (!rows.length && !document.querySelector("#live-dialog").open)
        document.querySelector("#live-content").innerHTML =
          '<article class="panel live-welcome"><p>Records could not be loaded.</p></article>';
    } finally {
      if(requestVersion!==version)return;
      loading = false;
      if (queued) {
        queued = false;
        load(true);
      }
    }
  }
  function showDialog(title, body, actions = "") {
    const d = document.querySelector("#live-dialog");
    if (!d.open) opener = document.activeElement;
    d.dataset.layout="compact";
    d.innerHTML = `<form id="live-form"><header class="dialog-header"><div><p class="eyebrow">${h(label(view))}</p><h2 id="live-dialog-title">${h(title)}</h2></div><button type="button" class="dialog-close" aria-label="Close dialog">×</button></header><p class="live-dialog-notice" role="status"></p><div class="live-dialog-body">${body}</div><footer class="dialog-actions" ${actions?"":"hidden"}>${actions}</footer></form>`;
    if(d.querySelector(".permission-groups"))d.dataset.layout="rights";
    d.querySelector(".dialog-close").onclick = () => d.close();
    d.querySelector("form").onsubmit = event => event.preventDefault();
    if (!d.open) d.showModal();
    return d;
  }
  function recordDescription(row) {
    if(view==='employees')return [row.firstname,row.lastname].filter(Boolean).join(' ')||rowKey(row);
    if(view==='departments')return row.deptname||row.deptcode;
    if(view==='jobs')return row.jobname||row.jobcode;
    return view === "users"
      ? row.name
      : row.custname ||
          row.description ||
          row.firstname ||
          row.transno ||
          rowKey(row);
  }
  function hrRecordMarkup(resource,overview){
    const tabs=resource==='products'?['overview','price-history']:resource==='departments'?['overview','jobs','employees']:['overview','employees'];
    return `<div class="entity-tabs hr-record-tabs" role="tablist" aria-label="Record details">${tabs.map((tab,i)=>`<button type="button" role="tab" id="hr-tab-${tab}" aria-controls="hr-pane-${tab}" aria-selected="${i===0}" tabindex="${i===0?'0':'-1'}" class="${i===0?'is-active':''}" data-hr-tab="${tab}">${h(tab==='price-history'?'Price history':tab[0].toUpperCase()+tab.slice(1))}</button>`).join('')}</div>${tabs.map((tab,i)=>`<div class="hr-record-pane" role="tabpanel" id="hr-pane-${tab}" aria-labelledby="hr-tab-${tab}" tabindex="0" ${i===0?'':'hidden'}>${tab==='overview'?overview:`<p>Loading ${tab==='price-history'?'price history':'active '+tab}…</p>`}</div>`).join('')}`;
  }
  function hrMemberTable(rows,fields,kind,emptyMessage){
    return `<div class="records-scroll"><table class="records-table hr-record-table"><thead><tr>${fields.map(field=>`<th scope="col">${h(fieldLabel(field))}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${fields.map(field=>`<td>${h(cell(row[field],field))}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${fields.length}" class="record-empty">${h(emptyMessage||'No active '+kind+'.')}</td></tr>`}</tbody></table></div>`;
  }
  async function wireHrRecordTabs(d,resource,key,initialTab='overview'){
    const tabs=d.querySelector('.hr-record-tabs'),buttons=[...tabs.querySelectorAll('[data-hr-tab]')];
    const select=button=>{for(const tab of buttons){const active=tab===button;tab.classList.toggle('is-active',active);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;d.querySelector('#hr-pane-'+tab.dataset.hrTab).hidden=!active;}};
    for(const button of buttons){button.onclick=()=>select(button);button.onkeydown=event=>{const index=buttons.indexOf(button);let next;if(event.key==='ArrowRight')next=(index+1)%buttons.length;else if(event.key==='ArrowLeft')next=(index+buttons.length-1)%buttons.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;else return;event.preventDefault();select(buttons[next]);buttons[next].focus();};}
    const initial=buttons.find(button=>button.dataset.hrTab===initialTab);if(initial)select(initial);
    try{
      const result=(await request(`/api/${resource}/${encodeURIComponent(key)}/${resource==='products'?'price-history':'members'}`)).data;
      if(!d.open||d.querySelector('.hr-record-tabs')!==tabs)return;
      if(resource==='products'){
        const history=result.history.map(row=>({...row,changed_at:row.changed_at?new Date(row.changed_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'}):'Existing record',change_kind:({initial:'Initial price',change:'Updated',inactive:'Made inactive',restore:'Restored'})[row.change_kind]||row.change_kind}));
        d.querySelector('#hr-pane-price-history').innerHTML=hrMemberTable(history,['effdate','unitprice','changed_at','change_kind'],'prices','No saved prices yet.');
        const price=d.querySelector('[data-record-field="current_price"] dd'),date=d.querySelector('[data-record-field="price_effective_date"] dd');if(price)price.textContent=money(result.current_price);if(date)date.textContent=result.price_effective_date||'—';return;
      }
      if(resource==='departments')d.querySelector('#hr-pane-jobs').innerHTML=hrMemberTable(result.jobs,['jobcode','jobname'],'jobs');
      d.querySelector('#hr-pane-employees').innerHTML=hrMemberTable(result.employees,['empno','lastname','firstname','gender'],'employees');
      const departments=d.querySelector('[data-hr-departments]');if(departments)departments.textContent=result.departments.length?result.departments.map(item=>`${item.deptname} (${item.deptcode})`).join(', '):'No current department assignments.';
    }catch(error){if(!d.open||d.querySelector('.hr-record-tabs')!==tabs)return;for(const pane of d.querySelectorAll('.hr-record-pane:not(#hr-pane-overview)'))pane.textContent=error.message;const departments=d.querySelector('[data-hr-departments]');if(departments)departments.textContent=error.message;}
  }
  async function openPriceUpdate(row){
    const parent=document.querySelector('#live-dialog'),title=parent.querySelector('#live-dialog-title');
    try{
      const snapshot=(await request('/api/products/'+encodeURIComponent(row.prodcode)+'/price-history')).data;
      if(!parent.open||parent.querySelector('#live-dialog-title')!==title)return;
      const d=showDialog('Update price - '+row.description,`<p class="live-price-summary">Current price: <strong>${h(money(snapshot.current_price))}</strong></p><label class="field"><span>New price</span><input name="unitprice" type="number" min="0.01" step="0.01" required value="${h(snapshot.current_price??'')}"></label><p class="live-price-note">Effective today in the Philippines. Earlier prices remain available in Price history.</p>`,'<button type="submit" class="module-primary" id="live-price-save">Save price</button>');
      d.querySelector('form').onsubmit=async event=>{event.preventDefault();const button=d.querySelector('#live-price-save');button.disabled=true;try{await send('/api/products/'+encodeURIComponent(row.prodcode)+'/price','POST',{unitprice:Number(d.querySelector('[name="unitprice"]').value),version:snapshot.version});d.close();await load(true);await openRecord(row,'price-history');}catch(error){d.querySelector('.live-dialog-notice').textContent=error.message;button.disabled=false;}};
    }catch(error){if(parent.open&&parent.querySelector('#live-dialog-title')===title)parent.querySelector('.live-dialog-notice').textContent=error.message;}
  }
  async function openRecord(row,initialTab='overview') {
    if(view==='roles'&&row.system_role){const body='<p>'+h(row.description)+'</p>'+hrMemberTable(row.members_details,['name','username','status'],'users','No accounts with this role.');showDialog(row.name,body,'');return;}
    if(view==="roles")return openRoleProfile(row);
    restoreKey = rowKey(row);
    const resource = view;
    try {
      const latest = (
        await request(
          view === "users" ? "/api/admin/users?status=all&limit=200" : urlFor(rowKey(row)),
        )
      ).data;
      row = Array.isArray(latest)
        ? latest.find((r) => r.id === row.id)
        : latest;
      if (!row) throw new Error("This record is no longer available.");
    } catch (e) {
      notice(e.message, true);
      return;
    }
    if (resource !== view) return;
    const fields =
      view === "roles" ? ["name","description","members","permission_count","status"] : view === "users"
        ? ["name", "username", "email", "role", "status"]
        : [
            ...new Set([
              ...cfg().pk,
              ...(view === "sales" ? ["products", "product_codes"] : []),
              ...(cfg().displayFields||cfg().fields),
              ...(view === "products"
                ? ["current_price", "price_effective_date"]
                : view === "sales"
                  ? ["total", "paid", "balance", "payment_terms", "next_payment_due", "next_payment_amount"]
                  : []),
            ]),
          ].concat(admin() ? ["is_deleted", "stamp"] : []).filter(field=>fieldVisible(field)&&!(view==='jobs'&&field==='deptname'));
    const editable = permitted(1) && !(view === "users" && (row.id === user.id || row.is_deleted));
    const archiveAction = view === "users" && editable && row.role !== "superadmin"
      ? '<button type="button" class="live-edit-icon live-archive-icon" id="live-archive-account" aria-label="Archive account" title="Archive account"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14M10 10v6m4-6v6"/></svg></button>'
      : "";
    const canManageAccount = view === "users" && editable && row.role !== "superadmin";
    const rightsAction = canManageAccount && row.account_type !== "customer"
      ? '<button type="button" class="dialog-secondary" id="live-rights">Assign rights</button>'
      : "";
    const inviteAction = canManageAccount
      ? '<button type="button" class="dialog-secondary" id="live-invite">Send setup link</button>'
      : "";
    let actions = `${archiveAction}${editable ? '<button type="button" class="live-edit-icon" id="live-edit" aria-label="Edit record" title="Edit record"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5 4 4M4 20l4.5-1L20 7.5a2.8 2.8 0 0 0-4-4L4.5 15Z"/><path d="M13 20h7"/></svg></button>' : ""}${rightsAction}${inviteAction}${view !== "users" && permitted(2) ? `<button type="button" class="${row.is_deleted ? "dialog-secondary" : "module-primary live-inactive-action"}" id="live-delete">${row.is_deleted ? "Restore" : "Make inactive"}</button>` : ""}`;
    if(view==='employees'&&admin()&&can('hr.empEdit')&&can('hr.empDelete')&&!row.is_deleted&&!row.sepdate)actions+='<button type="button" class="dialog-secondary live-danger" id="live-fire">Fire employee</button>';
    if(view==='products'&&!row.is_deleted&&can('products.priceAdd')&&can('products.priceEdit'))actions+='<button type="button" class="module-primary" id="live-update-price">Update price</button>';
    const hrRecord=['departments','jobs','products'].includes(view);
    const overview=`<dl class="live-record">${fields.map((f) => `<div data-record-field="${h(f)}"><dt>${h(fieldLabel(f))}</dt><dd>${cellMarkup(row, f)}</dd></div>`).join("")}${view==='jobs'?'<div><dt>Departments</dt><dd data-hr-departments>Loading current departments…</dd></div>':''}</dl>`;
    const d = showDialog(
      recordDescription(row),
      hrRecord?hrRecordMarkup(view,overview):overview,
      actions,
    );
    if(hrRecord){d.dataset.layout='standard';wireHrRecordTabs(d,view,rowKey(row),initialTab);}
    const related=(hrRecord?[]:schema.related?.[view]||[]).map(link=>{const href=recordLink(link,row);return href?`<a class="record-action" data-record-link href="${h(href)}">${h(label(link.resource))}</a>`:"";}).filter(Boolean);
    if(related.length){const links=document.createElement("p");links.innerHTML=related.join(" · ");d.querySelector(".live-dialog-body").append(links);}
    bindRecordLinks(d);
    d.querySelector("form").onsubmit = (e) => e.preventDefault();
    d.querySelector('#live-update-price')?.addEventListener('click',()=>openPriceUpdate(row));
    d.querySelector('#live-fire')?.addEventListener('click',()=>{
      const confirmation=showDialog('Fire employee','<p>Fire <strong>'+h(recordDescription(row))+'</strong> ('+h(row.empno)+')?</p><p>This will archive the employee, mark them inactive, and set the separation date to today in the Philippines. Past jobs, sales and payments will remain saved.</p>','<button type="submit" class="module-primary" id="live-confirm-fire">Confirm fire employee</button>');
      confirmation.querySelector('form').onsubmit=async event=>{event.preventDefault();const button=confirmation.querySelector('#live-confirm-fire');button.disabled=true;try{await send('/api/employees/'+encodeURIComponent(row.empno)+'/fire','POST',{confirm:true},row);confirmation.close();await load(true);}catch(error){confirmation.querySelector('.live-dialog-notice').textContent=error.message;button.disabled=false;}};
    });
    d.querySelector("#live-archive-account")?.addEventListener("click", () => {
      const confirmation = showDialog("Archive account",
        `<p>Archive <strong>${h(row.name)}</strong> (${h(accountRoleLabel(row))})? They will lose access to this account immediately.</p>`,
        '<button type="submit" id="live-confirm-archive" class="dialog-secondary live-danger">Archive account</button>');
      confirmation.querySelector("form").onsubmit = async (event) => {
        event.preventDefault();
        const button = confirmation.querySelector("#live-confirm-archive");
        button.disabled = true;
        try {
          await send(urlFor(row.id) + "/archive", "POST", {}, row);
          confirmation.close();
          d.close();
          await load(true);
        } catch (error) {
          confirmation.querySelector(".live-dialog-notice").textContent = error.message;
        } finally {
          button.disabled = false;
        }
      };
    });
    d.querySelector("#live-edit")?.addEventListener("click", () =>
      openForm(row),
    );
    d.querySelector("#live-rights")?.addEventListener("click", () =>
      openRights(row),
    );
    d.querySelector("#live-invite")?.addEventListener("click", async (e) => {
      e.currentTarget.disabled = true;
      try {
        const r = await send(urlFor(row.id) + "/invite", "POST", {});
        d.querySelector(".live-dialog-notice").textContent = r.message;
      } catch (error) {
        d.querySelector(".live-dialog-notice").textContent = error.message;
      } finally {
        e.currentTarget.disabled = false;
      }
    });
    d.querySelector("#live-delete")?.addEventListener("click",async()=>{
      if(!row.is_deleted){
        const trigger=d.querySelector('#live-delete');trigger.disabled=true;
        try{
          const plan=(await request(urlFor(rowKey(row))+'/inactivation')).data;
          const grouped={};for(const item of plan){const resource=Object.entries(schema.resources).find(([,c])=>c.table===item.table)?.[0]||item.table;(grouped[resource]??=[]).push(item.key);}
          const order=Object.keys(schema.resources),sections=Object.entries(grouped).sort(([a],[b])=>(a===view?-1:order.indexOf(a))-(b===view?-1:order.indexOf(b)));
          const body='<p class="live-inactivation-intro">Make this record and the related records below inactive together? Their saved history will remain available.</p><div class="live-inactivation-list">'+sections.map(([resource,keys])=>'<section class="live-inactivation-group"><header><h3>'+h(label(resource))+'</h3><span>'+keys.length+' record'+(keys.length===1?'':'s')+'</span></header>'+hrMemberTable(keys,schema.resources[resource]?.pk||Object.keys(keys[0]),resource)+'</section>').join('')+'</div><p class="live-inactivation-note">Nothing is permanently erased. Already inactive records stay unchanged. Restore parent records before related records.</p>';
          const confirmation=showDialog('Make inactive',body,'<button type="submit" class="module-primary live-inactive-action" id="live-confirm-inactive">Make '+plan.length+' record'+(plan.length===1?'':'s')+' inactive</button>');
          confirmation.dataset.layout='standard';
          confirmation.querySelector('form').onsubmit=async event=>{event.preventDefault();const button=confirmation.querySelector('#live-confirm-inactive');button.disabled=true;try{await send(urlFor(rowKey(row))+'/inactivate','POST',{plan});confirmation.close();await load(true);}catch(error){confirmation.querySelector('.live-dialog-notice').textContent=error.message;button.disabled=false;}};
        }catch(error){d.querySelector('.live-dialog-notice').textContent=error.message;trigger.disabled=false;}
        return;
      }
      const button=d.querySelector('#live-delete');button.textContent='Confirm restore';d.querySelector('.live-dialog-notice').textContent='Restore this record to active records? Related records will keep their current status.';
      button.onclick=async()=>{button.disabled=true;try{await send(urlFor(rowKey(row))+'/restore','POST',undefined,row);d.close();await load(true);}catch(error){d.querySelector('.live-dialog-notice').textContent=error.message;button.disabled=false;}};
    },{once:true});
  }

  function input(field, row, editing) {
    if(!editing && schema.autoCodes?.[view]?.field===field)return `<label class="field"><span>${h(fieldLabel(field))}</span><input name="${field}" value="" placeholder="Generating code…" readonly data-auto-code><small>Assigned automatically when saved.</small></label>`;
    const meta = view==='jobs'&&field==='deptcode'?['Department',...schema.fields[field].slice(1)]:schema.fields[field],
      foreign = schema.lookups[view]?.[field];
    const immutable = editing && (cfg().pk.includes(field)||(view==='jobs'&&field==='jobprefix'));
    const required =
      cfg().pk.includes(field) || (view==='jobs'&&field==='deptcode') ||
      !["birthdate", "gender", "sepdate", "deptcode"].includes(field);
    const attrs = `name="${field}" ${required ? "required" : ""} ${immutable ? "disabled" : ""}`;
    const raw = row?.[field] ?? "";
    const value = meta[1] === "date" ? String(raw).slice(0, 10) : raw;
    let control;
    if (foreign && !immutable)
      control = `<select ${attrs} data-lookup="${foreign}" data-purpose="${view}" data-selected="${h(value)}"><option value="">Loading choices…</option></select>`;
    else if (meta[1] === "select")
      control = `<select ${attrs}><option value="">Select ${h(meta[0].toLowerCase())}</option>${meta[2].map((v) => `<option value="${v}" ${v === value ? "selected" : ""}>${h(/^\d+D$/.test(v) ? `${parseInt(v, 10)} days` : v === "COD" ? "Cash on delivery" : v)}</option>`).join("")}</select>`;
    else
      control = `<input ${attrs} type="${meta[1]}" value="${h(value === "" || value == null ? value : field === "quantity" ? String(parseInt(value, 10)) : value)}" ${typeof meta[2] === "number" ? `maxlength="${meta[2]}"` : ""} ${field === "quantity" ? 'data-whole-number min="1" step="1" inputmode="numeric"' : meta[1] === "number" ? 'min="0" step="0.01"' : ""}>`;
    return `<label class="field"><span>${h(meta[0])}${required ? "" : " (optional)"}</span>${control}</label>`;
  }
  async function lookup(name, purpose) {
    let result = [],
      offset = 0;
    for (;;) {
      const r = await request(
        `/api/lookups/${name}?for=${purpose}&offset=${offset}`,
      );
      result.push(...r.data);
      if (r.data.length < 200 || result.length >= r.count) break;
      offset += 200;
    }
    return result;
  }
  function optionLabel(name, row) {
    return name === "customers"
      ? `${row.custno} · ${row.custname}`
      : name === "employees"
        ? `${row.empno} · ${row.firstname} ${row.lastname}`
        : name === "products"
          ? `${row.prodcode} · ${row.description}`
          : name === "departments"
            ? `${row.deptcode} · ${row.deptname}`
            : name === "jobs"
              ? `${row.jobcode} · ${row.jobname||row.jobdesc}`
              : `${row.transno} · ${String(row.salesdate).slice(0, 10)}`;
  }
  async function refreshChoices(d) {
    const nodes = [...d.querySelectorAll("select[data-lookup]")];
    const cache = new Map();
    for (const select of nodes) {
      if (!select.isConnected) continue;
      const key = select.dataset.lookup + "|" + select.dataset.purpose;
      if (!cache.has(key))
        cache.set(key, lookup(select.dataset.lookup, select.dataset.purpose));
      const data = await cache.get(key);
      if (!select.isConnected) continue;
      const value = select.dataset.loaded
        ? select.value
        : select.dataset.selected || "";
      const name = select.dataset.lookup;
      const pk = schema.resources[name].pk[0];
      const old = select.innerHTML;
      const options =
        `<option value="">${data.length ? "Select a record" : "No active records available"}</option>` +
        data
          .map(
            (row) =>
              `<option value="${h(row[pk])}">${h(optionLabel(name, row))}</option>`,
          )
          .join("");
      if (old !== options) {
        select.innerHTML = options;
        if (value && data.some((row) => String(row[pk]) === value))
          select.value = value;
        else if (value) {
          const missing = new Option(
            value + " · no longer active",
            value,
            true,
            true,
          );
          missing.disabled = true;
          select.add(missing);
        }
      }
      select.dataset.loaded = "true";
      select.disabled = !data.length;
    }
  }
  async function openForm(row = null) {
    if (!row && ["sales","sale-details"].includes(view)) return openSaleForm();
    if (!permitted(row ? 1 : 0)) return;
    const isUser = view === "users";
    const resource = view;
    const editing = !!row;
    const permissionProfiles = isUser && editing && ["admin","user"].includes(row.role) && (row.role === "user" || user.role === "superadmin")
      ? (await request("/api/admin/roles?status=all&limit=200")).data
      : [];
    const permissionRoleField = row?.account_type !== "customer" && (permissionProfiles.length || row?.permission_role_id)
      ? `<label class="field"><span>Access profile</span><select name="permission_role_id"><option value="">Custom permissions</option>${permissionProfiles
          .sort(roleOrder)
          .filter(profile=>roleFitsAccount(profile,row)&&(profile.status==="active"||profile.id===row.permission_role_id))
          .map(profile=>`<option value="${h(profile.id)}" ${profile.id===row.permission_role_id?"selected":""} ${profile.status==="inactive"?"disabled":""} ${profile.built_in==="user"?"hidden":""}>${h(profile.built_in==="user"?"Current access":profile.name)}${profile.status==="inactive"?" (inactive)":""}</option>`).join("")}</select></label>`
      : "";
    const c = cfg();
    const automatic=!editing&&schema.autoCodes?.[view];
    const fields = (isUser ? [] : automatic ? [...new Set([automatic.field,...c.fields])] : c.fields).filter(field=>!(view==='employees'&&!editing&&field==='sepdate')&&!(view==='jobs'&&field==='jobprefix'));
    let body = isUser
      ? `<div class="dialog-fields"><label class="field"><span>Name</span><input name="name" maxlength="160" value="${h(row?.name || "")}" required></label><label class="field"><span>Email</span><input name="email" type="email" maxlength="254" value="${h(row?.email || "")}" required></label><label class="field"><span>Role</span><select name="role" ${user.role !== "superadmin" || (row?.role === "superadmin" || row?.account_type === "customer") ? "disabled" : ""}>${(row?.account_type === "customer" ? [row.role] : ["user", "admin", ...(row?.role === "superadmin" ? ["superadmin"] : [])]).map((v) => `<option value="${v}" ${v === (row?.role || "user") ? "selected" : ""}>${h(accountRoleLabel({role:v,account_type:row?.account_type}))}</option>`).join("")}</select></label>${permissionRoleField}${editing ? `<label class="field"><span>Status</span><select name="status"><option value="pending" ${row.status === "pending" ? "selected" : ""}>Pending</option><option value="approved" ${row.status === "approved" ? "selected" : ""} ${user.role !== "superadmin" ? "disabled" : ""}>Approved</option><option value="disapproved" ${row.status === "disapproved" ? "selected" : ""}>Disapproved</option><option value="blocked" ${row.status === "blocked" ? "selected" : ""}>Blocked</option></select></label>` : "<p>New accounts await approval. Passwords are set through a setup link.</p>"}</div>`
      : `<div class="dialog-fields">${fields.map((f) => input(f, row, editing)).join("")}</div>`;
    if(view==='employees'&&!editing&&can('hr.jhAdd'))body+='<section class="live-employee-job"><h3>Job assignment (optional)</h3><div class="dialog-fields"><label class="field"><span>Job</span><select data-assignment="jobcode" data-lookup="jobs" data-purpose="employees"><option value="">Select a job</option></select></label><label class="field"><span>Department (optional)</span><select data-assignment="deptcode" data-lookup="departments" data-purpose="employees"><option value="">Select a department</option></select></label><label class="field"><span>Salary</span><input data-assignment="salary" type="number" min="0" step="0.01" disabled></label><label class="field"><span>Effective date</span><input data-assignment="effdate" type="date" disabled></label></div></section>';
    if(automatic?.choosePrefix)body+=`<label class="field"><span>Code prefix</span><select name="_code_prefix" required><option value="">Loading prefixes…</option></select></label>`;
    const d = showDialog(
      `${editing ? "Edit" : "Add"} ${singular(view)}`,
      `<fieldset class="live-edit-fields" data-record-key="${h(row ? rowKey(row) : "")}" data-record-version="${h(row?.updated_at || "")}">${body}</fieldset>`,
      '<button type="submit" class="module-primary" id="live-save">Save</button>',
    );
    d.dataset.layout=view==="sales"?"sale":fields.length>4?"standard":"compact";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.className = "dialog-secondary";
    reload.textContent = "Reload saved record";
    reload.hidden = !editing;
    reload.onclick = async () => {
      d.close();
      await openRecord(row);
    };
    d.querySelector(".dialog-actions").prepend(reload);
    if(isUser&&editing){
      const systemRole=d.querySelector('[name="role"]'),permissionRole=d.querySelector('[name="permission_role_id"]');
      if(permissionRole&&systemRole){
        const syncPermissionRole=()=>{permissionRole.disabled=systemRole.value!=="user";if(permissionRole.disabled)permissionRole.value="";};
        systemRole.addEventListener("change",syncPermissionRole);syncPermissionRole();
      }
    }
    if(view==='employees'&&!editing&&d.querySelector('[data-assignment="jobcode"]')){
      const job=d.querySelector('[data-assignment="jobcode"]'),salary=d.querySelector('[data-assignment="salary"]'),effective=d.querySelector('[data-assignment="effdate"]'),hire=d.querySelector('[name="hiredate"]');
      job.onchange=()=>{const selected=!!job.value;for(const el of [salary,effective]){el.disabled=!selected;el.required=selected;}if(selected&&!effective.value)effective.value=hire.value;};
      hire.onchange=()=>{if(!effective.dataset.manual)effective.value=hire.value;};effective.onchange=()=>{effective.dataset.manual='true';};
    }
    try {
      await refreshChoices(d);
    } catch (e) {
      d.querySelector(".live-dialog-notice").textContent = e.message;
    }
    if(automatic){
      let codePreviewVersion=0;
      const preview=async(prefix)=>{const attempt=++codePreviewVersion;d.querySelector("[data-auto-code]").value="";const result=(await request(`/api/next-code/${resource}`+(prefix?`?${automatic.departmentPrefix?"deptcode":"prefix"}=${encodeURIComponent(prefix)}`:""))).data;if(!d.open||resource!==view||attempt!==codePreviewVersion)return;d.querySelector("[data-auto-code]").value=result.code;const select=d.querySelector('[name="_code_prefix"]');if(select){select.innerHTML=result.prefixes.map(p=>`<option value="${h(p)}">${h(p)}</option>`).join("");select.value=result.prefix;select.onchange=()=>preview(select.value).catch(e=>d.querySelector(".live-dialog-notice").textContent=e.message);}};
      if(automatic.departmentPrefix){
        const department=d.querySelector('[name="deptcode"]');d.querySelector('[data-auto-code]').placeholder='Choose department first';
        department.onchange=()=>{d.querySelector('[data-auto-code]').value='';d.querySelector('.live-dialog-notice').textContent='';if(department.value)preview(department.value).catch(e=>d.querySelector('.live-dialog-notice').textContent=e.message);};
      }else try{await preview();}catch(e){d.querySelector(".live-dialog-notice").textContent=e.message;}
    }
    if (!d.open || resource !== view) return;
    d.querySelector("form").onsubmit = async (event) => {
      event.preventDefault();
      const button = d.querySelector("#live-save");
      button.disabled = true;
      d.querySelector(".live-dialog-notice").textContent = "Saving…";
      try {
        if (d.querySelector("select[data-lookup][required]:disabled"))
          throw new Error("Add the required related records before saving.");
        const payload = {};
        for (const element of d.querySelectorAll("[name]")) {
          if (element.disabled || element.closest(".live-sale-line")) continue;
          const key = element.name;
          if(!editing && automatic?.field===key)continue;
          let value = element.value;
          if (!isUser && schema.fields[key]?.[1] === "number")
            value = value === "" ? null : Number(value);
          else if (value === "") value = null;
          if (!editing || value !== row[key]) payload[key] = value;
        }
        if(resource==='employees'&&!editing&&d.querySelector('[data-assignment="jobcode"]')?.value){
          const value=field=>d.querySelector('[data-assignment="'+field+'"]').value;
          payload.job_assignment={jobcode:value('jobcode'),deptcode:value('deptcode')||null,effdate:value('effdate'),salary:Number(value('salary'))};
        }
        const permissionRole=d.querySelector('[name="permission_role_id"]');
        // A change of account type moves the account to its new built-in role automatically.
        const accountTypeChanged=isUser&&editing&&payload.role!==undefined&&payload.role!==row.role;
        const permissionRoleChanged=isUser&&editing&&!accountTypeChanged&&permissionRole&&!permissionRole.disabled&&(permissionRole.value||null)!==(row.permission_role_id||null);
        delete payload.permission_role_id;
        if (!Object.keys(payload).length&&!permissionRoleChanged) {
          d.close();
          return;
        }
        let savedRow=row;
        if(Object.keys(payload).length){
          const result=await send(
            editing
              ? urlFor(rowKey(row))
              : isUser
                ? "/api/admin/users"
                : "/api/" + resource,
            editing ? (isUser ? "PUT" : "PATCH") : "POST",
            payload,
            row,
          );
          savedRow=result.data||row;
        }
        if(permissionRoleChanged)await send(`/api/admin/users/${row.id}/permission-role`,"PUT",{permission_role_id:permissionRole.value||null},savedRow);
        d.close();
        await load(true);
      } catch (e) {
        d.querySelector(".live-dialog-notice").textContent = e.message;
      } finally {
        if (button.isConnected) button.disabled = false;
      }
    };
  }
  // Searchable dropdown that also accepts typing. Options: [{value,label,hint}].
  let comboCount=0;
  const chevron='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  function comboMarkup(name,placeholder,ariaLabel){
    const id="live-combo-"+(++comboCount);
    return `<div class="live-combo" data-combo="${h(name)}"><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}" autocomplete="off" placeholder="${h(placeholder)}" aria-label="${h(ariaLabel)}"><button type="button" class="live-combo-toggle" tabindex="-1" aria-label="Show ${h(ariaLabel.toLowerCase())} options">${chevron}</button><ul class="live-combo-list" role="listbox" id="${id}" aria-label="${h(ariaLabel)}" hidden></ul></div>`;
  }
  function bindCombo(root,{onPick=()=>{},invalid="Choose an existing option."}={}){
    const input=root.querySelector("input"),list=root.querySelector("ul");
    let options=[],shown=[],active=-1,picked=null;
    const close=()=>{list.hidden=true;input.setAttribute("aria-expanded","false");input.removeAttribute("aria-activedescendant");active=-1;};
    const highlight=index=>{active=index;list.querySelectorAll("li").forEach((li,n)=>li.setAttribute("aria-selected",String(n===index)));const li=list.children[index];if(li){input.setAttribute("aria-activedescendant",li.id);li.scrollIntoView({block:"nearest"});}};
    const open=(filter="")=>{const q=filter.trim().toLowerCase();shown=options.filter(o=>!q||o.label.toLowerCase().includes(q)||String(o.hint||"").toLowerCase().includes(q)).slice(0,80);
      list.innerHTML=shown.length?shown.map((o,n)=>`<li role="option" id="${list.id}-${n}" aria-selected="false"><span>${h(o.label)}</span>${o.hint?`<small>${h(o.hint)}</small>`:""}</li>`).join(""):'<li class="live-combo-empty" role="presentation">No matches</li>';
      // Float the list over the dialog so the dialog's scroll area never cuts it off; open upward when there is no room below.
      const box=input.getBoundingClientRect(),below=innerHeight-box.bottom;
      list.style.left=box.left+"px";list.style.width=box.width+"px";
      if(below<240&&box.top>below){list.style.top="auto";list.style.bottom=(innerHeight-box.top+4)+"px";}else{list.style.bottom="auto";list.style.top=(box.bottom+4)+"px";}
      list.hidden=false;input.setAttribute("aria-expanded","true");active=-1;};
    const onScroll=event=>{if(!root.isConnected){document.removeEventListener("scroll",onScroll,true);return;}if(!list.hidden&&!list.contains(event.target))close();};
    document.addEventListener("scroll",onScroll,true);
    const pick=(option,notify=true)=>{picked=option;input.value=option?option.label:input.value;input.setCustomValidity("");root.dataset.value=option?option.value:"";close();if(notify)onPick(option);};
    const resolve=()=>{const text=input.value.trim().toLowerCase();if(picked&&input.value===picked.label)return;
      const match=text&&options.find(o=>o.label.toLowerCase()===text||String(o.value).toLowerCase()===text||o.label.toLowerCase().startsWith(text+" ·"));
      if(match)pick(match);else{picked=null;root.dataset.value="";input.setCustomValidity(text?invalid:"");onPick(null);}};
    input.addEventListener("input",()=>{picked=null;root.dataset.value="";input.setCustomValidity("");open(input.value);});
    input.addEventListener("focus",()=>open(""));
    input.addEventListener("keydown",event=>{
      if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();if(list.hidden)open("");const count=shown.length;if(count)highlight(event.key==="ArrowDown"?(active+1)%count:(active-1+count)%count);}
      else if(event.key==="Enter"&&!list.hidden&&active>=0){event.preventDefault();pick(shown[active]);}
      else if(event.key==="Escape"&&!list.hidden){event.preventDefault();event.stopPropagation();close();}
      else if(event.key==="Tab")close();});
    input.addEventListener("blur",()=>{close();resolve();});
    list.addEventListener("mousedown",event=>{event.preventDefault();const li=event.target.closest("li[role=option]");if(li)pick(shown[[...list.children].indexOf(li)]);});
    root.querySelector(".live-combo-toggle").addEventListener("mousedown",event=>{event.preventDefault();if(list.hidden){input.focus();open("");}else close();});
    return {
      setOptions(next){options=next;if(picked){const again=options.find(o=>o.value===picked.value&&o.label===picked.label);if(!again){picked=null;root.dataset.value="";}}},
      set(value){const option=options.find(o=>o.value===value);if(option)pick(option,false);else{picked=null;input.value="";root.dataset.value="";input.setCustomValidity("");}},
      value:()=>root.dataset.value||"",input};
  }
  // Add sale: header (preset Sale ID, date, customer, address, employee) plus product lines priced from the current price list.
  // Mirrors the database schedule: one payment every 30 days, the last on the final day of the term.
  function paymentPlan(sum,start,mode,days){
    if(mode!=="installment")return `Paid in full on the sale date (${money(sum)}).`;
    if(!start||!days)return "";
    const count=Math.ceil(days/30),cents=Math.round(sum*100),each=Math.round(cents/count);
    const due=n=>{const at=new Date(start+"T00:00:00Z");at.setUTCDate(at.getUTCDate()+Math.min(30*n,days));return at.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});};
    const parts=Array.from({length:count},(_,i)=>`${money((i===count-1?cents-each*(count-1):each)/100)} on ${due(i+1)}`);
    return `${count} monthly payment${count===1?"":"s"}: ${parts.join(", ")}.`;
  }
  async function openSaleForm(){
    if(!(can("sales.add")&&can("sales.detailAdd")))return;
    const SELF="__this_account__";
    const local=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
    const body=`<div class="dialog-fields live-sale-header"><label class="field"><span>Sale ID</span><input name="transno" readonly data-auto-code placeholder="Generating code…"><small>Assigned automatically when saved.</small></label><label class="field"><span>Sale date</span><input name="salesdate" type="date" value="${local}" required></label><div class="field"><span>Customer</span>${comboMarkup("custno","Search code or name","Customer")}</div><div class="field"><span>Handled by</span>${comboMarkup("empno","Search number or name","Employee")}</div><div class="field live-sale-address"><span>Address</span>${comboMarkup("address","Search or type an address","Address")}<small>Comes from the customer record. Picking an address selects its customer.</small></div><label class="field"><span>Mode of payment</span><select name="payment_mode" required><option value="cod">Cash on delivery</option><option value="installment">Installment</option></select><small>Preset from the payment terms on file.</small></label><label class="field" data-installment-field hidden><span>Installment term</span><select name="installment_days"><option value="30">30 days</option><option value="45">45 days</option><option value="60">60 days</option><option value="90">90 days</option></select><small>Paid monthly until the term ends.</small></label></div><section class="live-sale-lines"><div class="live-sale-lines-heading"><h3>Sale items</h3><button type="button" class="dialog-secondary" id="live-line-add">+ Add item</button></div><p>Each price is the product's current price on the sale date and can't be edited here.</p><div id="live-lines"></div><p class="live-sale-total">Total <strong id="live-sale-total">—</strong></p><p class="live-sale-schedule" id="live-sale-schedule" aria-live="polite"></p></section>`;
    const d=showDialog("Add sale",`<fieldset class="live-edit-fields">${body}</fieldset>`,'<button type="submit" class="module-primary" id="live-save">Save sale</button>');
    d.dataset.layout="sale";
    const say=text=>{d.querySelector(".live-dialog-notice").textContent=text;};
    const date=d.querySelector('[name="salesdate"]');
    const mode=d.querySelector('[name="payment_mode"]'),term=d.querySelector('[name="installment_days"]');
    let customerRecords=[];
    // A customer's payment term (COD, 30D, 45D, 60D, 90D) presets how this sale is paid; it can still be changed.
    const presetPayment=code=>{const payterm=customerRecords.find(r=>r.custno===code)?.payterm;if(!payterm)return;mode.value=payterm==="COD"?"cod":"installment";if(payterm!=="COD")term.value=String(parseInt(payterm,10));showTerm();};
    const showTerm=()=>{d.querySelector("[data-installment-field]").hidden=mode.value!=="installment";total();};
    mode.onchange=showTerm;term.onchange=()=>total();
    const customer=bindCombo(d.querySelector('[data-combo="custno"]'),{invalid:"Choose an existing customer.",onPick:option=>{address.set(option?.value||"");if(option)presetPayment(option.value);}});
    const address=bindCombo(d.querySelector('[data-combo="address"]'),{invalid:"No customer has this address. Choose one from the list.",onPick:option=>{if(option){customer.set(option.value);presetPayment(option.value);}}});
    const employee=bindCombo(d.querySelector('[data-combo="empno"]'),{invalid:"Choose an existing employee."});
    let products=[];
    const lines=()=>[...d.querySelectorAll(".live-sale-line")];
    const total=()=>{let sum=0,complete=true;for(const line of lines()){const price=line.dataset.unitPrice,quantity=Number(line.querySelector("[data-quantity]").value);if(!price||!Number.isSafeInteger(quantity)||quantity<1){complete=false;line.querySelector("[data-total]").textContent="—";continue;}const amount=Number(price)*quantity;line.querySelector("[data-total]").textContent=money(amount);sum+=amount;}d.querySelector("#live-sale-total").textContent=complete&&lines().length?money(sum):"—";d.querySelector("#live-sale-schedule").textContent=complete&&lines().length?paymentPlan(sum,date.value,mode.value,Number(term.value)):"";};
    const price=async line=>{
      const code=line.combo.value(),sequence=String((Number(line.dataset.request)||0)+1);line.dataset.request=sequence;line.dataset.unitPrice="";
      const field=line.querySelector("[data-price]");
      if(!code||!date.value){field.value="";field.placeholder=date.value?"—":"Pick a date";total();return;}
      field.value="";field.placeholder="Loading…";
      try{const {data}=await request(`/api/sale-price?product=${encodeURIComponent(code)}&date=${date.value}`);if(line.dataset.request!==sequence)return;line.dataset.unitPrice=data?String(data.unitprice):"";field.value=data?money(data.unitprice):"";field.placeholder=data?"":"No price";}
      catch(error){say(error.message);}
      total();
    };
    const repriceAll=()=>lines().forEach(price);
    const addLine=()=>{
      const line=document.createElement("div");line.className="live-sale-line";
      line.innerHTML=`<div class="field"><span>Product</span>${comboMarkup("prodcode","Search code or name","Product")}</div><label class="field"><span>Quantity</span><div class="live-stepper"><button type="button" data-step="-1" aria-label="Decrease quantity">−</button><input data-quantity data-whole-number type="number" min="1" max="9999" step="1" value="1" inputmode="numeric" required aria-label="Quantity"><button type="button" data-step="1" aria-label="Increase quantity">+</button></div></label><label class="field"><span>Current price</span><input data-price readonly tabindex="-1" placeholder="—"></label><div class="field"><span>Line total</span><output data-total>—</output></div><button type="button" class="live-line-remove" aria-label="Remove item" title="Remove item">×</button>`;
      d.querySelector("#live-lines").append(line);
      line.combo=bindCombo(line.querySelector('[data-combo="prodcode"]'),{invalid:"Choose an existing product.",onPick:()=>price(line)});
      line.combo.setOptions(products);
      const quantity=line.querySelector("[data-quantity]");
      quantity.oninput=total;
      line.querySelectorAll("[data-step]").forEach(button=>button.onclick=()=>{const next=Math.max(1,Math.round((Number(quantity.value)||0)+Number(button.dataset.step)));quantity.value=String(next);total();});
      line.querySelector(".live-line-remove").onclick=()=>{if(lines().length===1){say("A sale needs at least one item.");return;}line.remove();total();};
      return line;
    };
    d.querySelector("#live-line-add").onclick=()=>addLine().querySelector('[role="combobox"]').focus();
    addLine();
    date.onchange=repriceAll;
    // A price changed on the Products page shows up as soon as this window is focused again.
    const onFocus=()=>{if(d.open)repriceAll();};
    window.addEventListener("focus",onFocus);
    d.addEventListener("close",()=>window.removeEventListener("focus",onFocus),{once:true});
    try{
      const [code,customers,employees,catalog]=await Promise.all([request("/api/next-code/sales"),lookup("customers","sales"),lookup("employees","sales"),lookup("products","sales")]);
      if(!d.open)return;
      d.querySelector("[data-auto-code]").value=code.data.code;
      customerRecords=customers;
      customer.setOptions(customers.map(r=>({value:r.custno,label:`${r.custno} · ${r.custname}`})));
      address.setOptions(customers.filter(r=>r.address).map(r=>({value:r.custno,label:r.address,hint:`${r.custno} · ${r.custname}`})));
      // "This account": no employee number; the sale's Last change records the signed-in account instead.
      employee.setOptions([{value:SELF,label:`This account · ${user.username||user.name}`,hint:"Recorded under your signed-in account"},...employees.map(r=>({value:r.empno,label:`${r.empno} · ${[r.firstname,r.lastname].filter(Boolean).join(" ")}`}))]);
      products=catalog.map(r=>({value:r.prodcode,label:`${r.prodcode} · ${r.description}`,hint:r.unit?`Unit: ${r.unit}`:""}));
      lines().forEach(line=>line.combo.setOptions(products));
    }catch(error){say(error.message);}
    d.querySelector("form").onsubmit=async event=>{
      event.preventDefault();
      const button=d.querySelector("#live-save");
      try{
        if(!customer.value())throw new Error("Choose a customer.");
        if(!employee.value())throw new Error("Choose the employee who handled the sale.");
        const items=lines().map(line=>({prodcode:line.combo.value(),quantity:Number(line.querySelector("[data-quantity]").value)}));
        if(items.some(item=>!item.prodcode))throw new Error("Choose a product for every sale item.");
        if(items.some(item=>!Number.isSafeInteger(item.quantity)||item.quantity<1))throw new Error("Enter a whole quantity of at least 1 for each sale item.");
        if(new Set(items.map(item=>item.prodcode)).size!==items.length)throw new Error("Each product can only be listed once. Change its quantity instead.");
        if(lines().some(line=>!line.dataset.unitPrice))throw new Error("Every product needs a price on the sale date.");
        button.disabled=true;say("Saving…");
        const result=await send("/api/sales","POST",{salesdate:date.value,custno:customer.value(),empno:employee.value()===SELF?null:employee.value(),payment_mode:mode.value,installment_days:mode.value==="installment"?Number(term.value):null,lines:items},null);
        d.close();
        await load(true);
        document.dispatchEvent(new Event("hope:sales-changed"));
        notice(result.data?.transno?`Sale ${result.data.transno} saved.`:"Sale saved.");
      }catch(error){say(error.message);}
      finally{if(button.isConnected)button.disabled=false;}
    };
  }
  function permissionsMarkup(catalogue,rights){
    const groups={};for(const [key,label]of Object.entries(catalogue))(groups[key.split('.')[0]]??=[]).push([key,label]);
    return `<div class="live-rights-tools"><span data-rights-count></span><button type="button" class="dialog-secondary" data-all>Select all</button><button type="button" class="dialog-secondary" data-none>Clear</button></div><div class="permission-groups">${Object.entries(groups).map(([mod,items])=>`<section class="permission-group"><div class="permission-group-heading"><label><input type="checkbox" data-gate="${mod}" ${rights[mod+'.view']?'checked':''}> <span>${h(catalogue[mod+'.view'])}</span></label></div><div>${items.filter(([key])=>!key.endsWith('.view')).map(([key,text])=>`<label><input type="checkbox" data-right="${key}" ${rights[key]?'checked':''}> <span>${h(text)}</span></label>`).join('')}</div></section>`).join('')}</div>`;
  }
  function bindPermissions(d){
    let locked=false;
    const read=()=>{const value={};d.querySelectorAll('[data-gate]').forEach(b=>value[b.dataset.gate+'.view']=b.checked);d.querySelectorAll('[data-right]').forEach(b=>value[b.dataset.right]=b.checked&&value[b.dataset.right.split('.')[0]+'.view']===true);return value;};
    const refresh=()=>{d.querySelectorAll('[data-gate]').forEach(g=>{g.disabled=locked;g.closest('.permission-group').querySelectorAll('[data-right]').forEach(b=>{b.disabled=locked||!g.checked;if(!g.checked)b.checked=false;});});d.querySelector('[data-rights-count]').textContent=Object.values(read()).filter(Boolean).length+' of '+Object.keys(read()).length+' permissions selected';d.querySelector('[data-all]').disabled=locked;d.querySelector('[data-none]').disabled=locked;};
    d.querySelectorAll('[data-gate]').forEach(g=>g.onchange=()=>{g.closest('.permission-group').querySelectorAll('[data-right]').forEach(b=>b.checked=g.checked);refresh();});
    d.querySelectorAll('[data-right]').forEach(b=>b.onchange=refresh);
    for(const [attr,value]of [['data-all',true],['data-none',false]])d.querySelector('['+attr+']').onclick=()=>{d.querySelectorAll('[data-gate],[data-right]').forEach(b=>b.checked=value);refresh();};
    const write=rights=>{d.querySelectorAll('[data-gate]').forEach(b=>b.checked=rights[b.dataset.gate+'.view']===true);d.querySelectorAll('[data-right]').forEach(b=>b.checked=rights[b.dataset.right]===true);refresh();};
    refresh();return {read,write,lock:value=>{locked=value;refresh();}};
  }
  // Built-in roles belong to their account type; custom roles apply to User accounts.
  const roleFitsAccount=(profile,account)=>account.account_type!=='customer'
    && (profile.built_in||'user')===account.role
    && (profile.built_in!=='user'||profile.id===account.permission_role_id);
  const roleOrder=(a,b)=>(a.built_in?{admin:0,user:1}[a.built_in]:2)-(b.built_in?{admin:0,user:1}[b.built_in]:2)||a.name.localeCompare(b.name);
  async function openRoleProfile(row=null){
    if(!admin())return;
    try{
      const [catalogueResponse,latest]=await Promise.all([request('/api/admin/rights-catalogue'),row?request('/api/admin/roles/'+row.id):Promise.resolve({data:null})]);row=latest.data;
      const builtIn=Boolean(row?.built_in || row?.name === "Staff");
      const statusField=row&&!builtIn?`<label class="field"><span>Status</span><select name="status"><option value="active" ${row.status!=='inactive'?'selected':''}>Active</option><option value="inactive" ${row.status==='inactive'?'selected':''}>Inactive</option></select></label>`:'';
      const body=`<div class="dialog-fields"><label class="field"><span>Role name</span><input name="name" maxlength="80" value="${h(row?.name||'')}" required ${builtIn?'readonly aria-readonly="true"':''}></label>${statusField}<label class="field field--full"><span>Description</span><textarea name="description" rows="2" maxlength="500">${h(row?.description||'')}</textarea></label></div><p class="live-role-note">${builtIn?`Built-in role. Its permissions apply to every ${h(row.name)} account that follows it; it cannot be renamed or made inactive.`:(row?'Inactive roles cannot be assigned until they are made active again.':'New roles are created Active.')+' Custom roles apply to User accounts.'}</p>`+permissionsMarkup(catalogueResponse.data,row?.rights||{});
      const d=showDialog(row?'Edit role':'Add role',body,'<button type="submit" class="module-primary" id="role-save">Save role</button>');
      const editor=bindPermissions(d);
      d.querySelector('form').onsubmit=async event=>{event.preventDefault();const button=d.querySelector('#role-save');button.disabled=true;try{await send('/api/admin/roles'+(row?'/'+row.id:''),row?'PUT':'POST',builtIn?{description:d.querySelector('[name="description"]').value,rights:editor.read()}:{name:d.querySelector('[name="name"]').value,description:d.querySelector('[name="description"]').value,status:row?d.querySelector('[name="status"]').value:'active',rights:editor.read()},row);d.close();await load(true);}catch(error){d.querySelector('.live-dialog-notice').textContent=error.message;}finally{if(button.isConnected)button.disabled=false;}};
    }catch(error){notice(error.message,true);}
  }
  async function openRoleMembers(role){
    try{
      const [latestRole,usersResponse]=await Promise.all([request('/api/admin/roles/'+role.id),request('/api/admin/users?status=all&limit=200')]);
      role=latestRole.data;
      const assignable=account=>roleFitsAccount(role,account)&&(account.role!=='admin'||user.role==='superadmin')&&account.status==='approved'&&!account.is_deleted;
      const eligible=usersResponse.data.filter(account=>assignable(account)&&account.permission_role_id!==role.id);
      const already=usersResponse.data.filter(account=>assignable(account)&&account.permission_role_id===role.id);
      const choices=eligible.length?eligible.map(account=>`<label class="role-member-choice"><input type="checkbox" name="role-member" value="${h(account.id)}"><span><strong>${h(account.name)}</strong><small>${h(account.username||account.email)}</small></span></label>`).join(''):'<p class="live-empty-copy">Every eligible account is already assigned to this role.</p>';
      const body=`<p class="live-role-note">Select approved ${role.built_in==='admin'?'Admin':'User'} accounts to add to <strong>${h(role.name)}</strong>. Existing role members are not changed.</p>${already.length?`<p class="role-member-summary">${already.length} current member${already.length===1?'':'s'}</p>`:''}<div class="role-member-list">${choices}</div>`;
      const footer=eligible.length&&role.status==='active'?'<button type="submit" class="module-primary" id="role-members-save">Add selected users</button>':'';
      const d=showDialog('Add users - '+role.name,body,footer);
      if(role.status!=='active'){d.querySelector('.live-dialog-notice').textContent='Activate this role before assigning users.';return;}
      if(!eligible.length)return;
      d.querySelector('form').onsubmit=async event=>{
        event.preventDefault();
        const selected=[...d.querySelectorAll('[name="role-member"]:checked')].map(box=>eligible.find(account=>account.id===box.value)).filter(Boolean);
        if(!selected.length){d.querySelector('.live-dialog-notice').textContent='Select at least one account.';return;}
        const button=d.querySelector('#role-members-save');button.disabled=true;
        let completed=0;
        try{
          for(const account of selected){await send('/api/admin/users/'+account.id+'/permission-role','PUT',{permission_role_id:role.id},account);completed++;}
          d.close();await load(true);notice(completed+' user'+(completed===1?'':'s')+' added to '+role.name+'.');
        }catch(error){d.querySelector('.live-dialog-notice').textContent=(completed?completed+' assigned before the error. ':'')+error.message;button.disabled=false;}
      };
    }catch(error){notice(error.message,true);}
  }
  async function openRights(row) {
    try{
      const [catalogueResponse,rightsResponse,rolesResponse]=await Promise.all([request('/api/admin/rights-catalogue'),request('/api/admin/users/'+row.id+'/rights'),['admin','user'].includes(row.role)?request('/api/admin/roles?status=all&limit=200'):Promise.resolve({data:[]})]);
      const fixed=row.role==='superadmin',profiles=rolesResponse.data.filter(p=>roleFitsAccount(p,row)).sort(roleOrder);
      const selector=['admin','user'].includes(row.role)?`<label class="field"><span>Access profile</span><select id="live-permission-role"><option value="">Custom permissions</option>${profiles.filter(p=>p.status==='active'||p.id===row.permission_role_id).map(p=>`<option value="${p.id}" ${p.id===row.permission_role_id?'selected':''} ${p.status==='inactive'?'disabled':''} ${p.built_in==="user"?"hidden":""}>${h(p.built_in==='user'?'Current access':p.name)}${p.status==='inactive'?' (inactive)':''}</option>`).join('')}</select></label><p class="live-role-note">Choose a named role to follow its permissions, or Custom permissions to edit this user only.</p>`:fixed?'<p class="live-role-note">Superadmin has fixed full access. Its permissions cannot be customized.</p>':'';
      const rights=fixed?Object.fromEntries(Object.keys(catalogueResponse.data).map(k=>[k,true])):rightsResponse.data;
      const d=showDialog('Assign rights - '+row.name,selector+permissionsMarkup(catalogueResponse.data,rights),fixed?'':'<button type="submit" class="module-primary" id="rights-save">Save rights</button>');
      const editor=bindPermissions(d),select=d.querySelector('#live-permission-role');
      editor.lock(fixed||!!select?.value);
      const updateRoleSelection=()=>{const profile=profiles.find(p=>p.id===select?.value);if(profile)editor.write(profile.status==='active'?profile.rights:{});editor.lock(fixed||!!select?.value);const save=d.querySelector('#rights-save');if(save)save.disabled=profile?.status==='inactive';if(profile?.status==='inactive')d.querySelector('.live-dialog-notice').textContent='This role is inactive. Choose an active role or Custom permissions.';else d.querySelector('.live-dialog-notice').textContent='';};
      updateRoleSelection();
      if(select)select.onchange=updateRoleSelection;
      d.querySelector('form').onsubmit=async event=>{event.preventDefault();if(fixed)return;const button=d.querySelector('#rights-save');button.disabled=true;try{if(select?.value)await send('/api/admin/users/'+row.id+'/permission-role','PUT',{permission_role_id:select.value},row);else await send('/api/admin/users/'+row.id+'/rights','PUT',{rights:editor.read()},row);d.close();await load(true);}catch(error){d.querySelector('.live-dialog-notice').textContent=error.message;}finally{if(button.isConnected)button.disabled=false;}};
    }catch(error){notice(error.message,true);}
  }
  async function loadAdministration() {
    if (
      view === "settings" &&
      document.querySelector("#live-settings")?.dataset.dirty === "true"
    )
      return;
    document.querySelector("#live-add").hidden = true;
    document.querySelector("#live-toolbar").hidden = !["audit-log","activities","registration-decisions"].includes(view);
    if(!["audit-log","activities","registration-decisions"].includes(view))document.querySelector("#live-filters").hidden=true;
    const result = await request('/api/admin/'+view);
    if(view==='activities')result.data=(await window.HopeTableGroups.collectPages(result,offset=>request('/api/admin/activities?limit=200&offset='+offset),lifecycle.signal)).data;
    if (["audit-log","activities","registration-decisions"].includes(view)) {
      const fields = [
        "action_at",
        "table_name",
        "record_key",
        "action",
        "action_by",
        "new_values",
      ];
      showAuxRows(result.data,"#live-content");
    } else {
      const values = Object.fromEntries(
        result.data.map((r) => [r.key, r.value]),
      );
      document.querySelector("#live-content").innerHTML =
        '<article class="panel live-welcome"><form id="live-settings">' +
        ["company_name", "company_address", "report_footer"]
          .map(
            (k) =>
              `<label class="field"><span>${h(k.replaceAll("_", " "))}</span><input name="${k}" value="${h(values[k] || "")}" maxlength="1000"></label>`,
          )
          .join("") +
        '<button class="module-primary">Save settings</button><p role="status"></p></form></article>';
      const form = document.querySelector("#live-settings");
      form.oninput = () => (form.dataset.dirty = "true");
      form.onsubmit = async (e) => {
        e.preventDefault();
        try {
          for (const el of form.querySelectorAll("input"))
            await send("/api/admin/settings/" + el.name, "PUT", {
              value: el.value,
            });
          form.dataset.dirty = "false";
          form.querySelector('[role="status"]').textContent = "Settings saved.";
        } catch (err) {
          form.querySelector('[role="status"]').textContent = err.message;
        }
      };
    }
  }
  const reportRights = {
    "top-customers": "topCustomers",
    "product-master-list": "productMaster",
    "top-products": "topProducts",
    "active-employees": "activeEmployees",
    "all-employees": "allEmployees",
    "employee-job-history": "empJobHistory",
    "top-sales": "topSales",
  };
  const reports = {
    "top-customers": "Top Customers",
    "product-master-list": "Product Master List",
    "top-products": "Top Products",
    "active-employees": "Active Employees",
    "all-employees": "All Employees",
    "employee-job-history": "Employee Job History",
    "top-sales": "Top Sales",
  };
  function renderReports() {
    lastReportUrl = null;
    const content = document.querySelector("#live-content");
    const tools = document.querySelector(".live-tools-host");
    if (content.contains(tools)) content.before(tools);
    document.querySelector("#live-tabs").hidden = true;
    document.querySelector("#live-toolbar").hidden = true;
    document.querySelector("#live-filter").closest("label").hidden = true;
    document.querySelector("#live-status").hidden = true;
    document.querySelector("#live-add").hidden = true;

    const options = Object.entries(reports)
      .filter(([key]) => can("reports." + reportRights[key]))
      .map(([key, name]) => `<option value="${key}">${name}</option>`).join("");
    content.innerHTML = `
      <section class="panel report-builder" aria-labelledby="report-builder-title">
        <h2 id="report-builder-title">Report setup</h2>
        <form id="live-reports">
          <div class="report-fields">
            <label class="field report-type"><span>Report</span><select name="report">${options}</select></label>
            <label class="field" data-report-date><span>From <small>optional</small></span><input name="from" type="date"></label>
            <label class="field" data-report-date><span>To <small>optional</small></span><input name="to" type="date"></label>
            <label class="field" id="report-top-label"><span>Top results</span><input name="top" type="number" value="10" min="1" max="100"></label>
            <label class="field" id="report-employee-label" hidden><span>Employee</span><select name="employee" data-lookup="employees" data-purpose="reports"><option value="">Select employee</option></select></label>
          </div>
          <div class="report-actions"><button class="module-primary" type="submit">Run report</button><p role="status"></p></div>
        </form>
      </section>
      <section class="panel report-results" aria-labelledby="report-result-title">
        <header class="report-result-header">
          <div><h2 id="report-result-title">Results</h2><p id="report-result-meta"></p></div>
          <button class="dialog-secondary" type="button" id="report-print" hidden>Print / Save as PDF</button>
        </header>
        <div id="report-result"><div class="report-empty">
          <span class="report-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h10l4 4v14H5zM14 3v5h5M9 17v-3m3 3v-5m3 5v-2"/></svg></span>
          <p>Run a report to see its results here.</p>
        </div></div>
      </section>`;

    const resultArea = content.querySelector("#report-result");
    resultArea.before(tools);
    const form = content.querySelector("#live-reports");
    const status = form.querySelector('[role="status"]');
    const run = form.querySelector('button[type="submit"]');
    const printButton = content.querySelector("#report-print");
    const syncFields = async () => {
      const key = form.elements.report.value;
      const needsEmployee = key === "employee-job-history";
      const isRanked = key.startsWith("top-");
      for (const field of form.querySelectorAll("[data-report-date]")) {
        field.hidden = !(needsEmployee || isRanked);
        field.querySelector("input").disabled = field.hidden;
      }
      form.querySelector("#report-employee-label").hidden = !needsEmployee;
      form.elements.employee.disabled = !needsEmployee;
      form.elements.employee.required = needsEmployee;
      form.querySelector("#report-top-label").hidden = !isRanked;
      form.elements.top.disabled = !isRanked;
      if (needsEmployee) await refreshChoices(form);
    };
    const updateFields = () => syncFields().catch((error) => { status.textContent = error.message; });
    form.elements.report.onchange = updateFields;
    updateFields();
    printButton.onclick = () => print();
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (run.disabled) return;
      const params = new URLSearchParams(new FormData(form));
      const report = params.get("report");
      params.delete("report");
      const reportUrl = "/api/reports/" + report + "?" + params;
      lastReportUrl = null;
      run.disabled = true;
      printButton.disabled = true;
      status.textContent = "Running report?";
      try {
        const result = await request(reportUrl);
        if (!form.isConnected) return;
        if (syncAccess(result.access)) {
          if (allowedViews().includes("reports")) renderReports();
          else showNoPermission();
          return;
        }
        lastReportUrl = reportUrl;
        content.querySelector("#report-result-title").textContent = reports[report];
        paintReportResults(result.data);
        status.textContent = "";
      } catch (error) {
        if (error.status === 401 || error.status === 403) {
          resultArea.replaceChildren();
          printButton.hidden = true;
          document.querySelector("#live-toolbar").hidden = true;
          try {
            syncAccess((await request("/api/auth/me")).data);
            if (!allowedViews().includes("reports")) showNoPermission();
            else renderReports();
          } catch {}
        }
        const currentStatus = content.querySelector('#live-reports [role="status"]');
        if (currentStatus) currentStatus.textContent = error.message;
      } finally {
        run.disabled = false;
        printButton.disabled = false;
      }
    };
  }
  function paintReportResults(data) {
    const meta = document.querySelector("#report-result-meta");
    meta.textContent = `${data.length} ${data.length === 1 ? "record" : "records"}`;
    document.querySelector("#report-print").hidden = !data.length;
    if (data.length) {
      showAuxRows(data, "#report-result");
    } else {
      auxiliaryRows = [];
      auxiliaryTarget = null;
      document.querySelector("#live-toolbar").hidden = true;
      document.querySelector("#report-result").innerHTML = '<p class="report-empty">No records match this report.</p>';
    }
  }

  async function start() {
    try {
      const params=new URLSearchParams(location.search);params.set("screen",module);params.set("status","active");params.set("limit","50");
      const boot=(await request("/api/ui-bootstrap?"+params)).data;
      user=boot.user;schema=boot.schema;
      const workspace=document.body.dataset.workspace||"admin";
      if(workspace==="staff"&&user.workspace!=="staff"){
        location.replace(user.workspace==="admin"?"/UI-UX/modules/dashboard/index.html":"/UI-UX/user/dashboard/index.html");
        return;
      }
      if(workspace==="admin"&&user.workspace!=="admin"){
        location.replace(user.workspace==="staff"?"/UI-UX/staff/modules/dashboard/index.html":"/UI-UX/user/dashboard/index.html");
        return;
      }
      if(boot.records)initialRecords={view:boot.view,result:boot.records};
      if(lifecycle.signal.aborted)return;
      await shell();
      if(lifecycle.signal.aborted)return;
      if(!allowedViews().includes(view)){showNoPermission();return;}
      await load(true);
      const route=new URLSearchParams(location.search);
      if(route.has("record") && cfg()) {
        const parts=route.get("record").split("~");
        if(parts.length===cfg().pk.length)await openRecord(Object.fromEntries(cfg().pk.map((key,i)=>[key,parts[i]])));
        else notice("Invalid record link.",true);
      } else if(route.get("action")==="add" && permitted(0)) openForm();
      timer = setInterval(() => {
        if (view === "reports") {
          const form = document.querySelector("#live-reports");
          if (form && !form.querySelector("#report-employee-label").hidden)
            refreshChoices(form).catch((e) => notice(e.message, true));
        }

        load();
      }, 5000);
      window.addEventListener("focus", () => load(), {signal:lifecycle.signal});
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) load();
      }, {signal:lifecycle.signal});
    } catch (error) {
      if(lifecycle.signal.aborted)return;
      const workspace=app.querySelector(".workspace");
      if(workspace)workspace.textContent=error.message;else app.textContent=error.message;
      app.setAttribute("aria-busy", "false");
    } finally {document.dispatchEvent(new Event("hope:ready"));}
  }
  start();
})();

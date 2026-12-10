(() => {
  const app=document.querySelector('#app'),workspace=document.querySelector('#staff-content');
  // Missing elements are reported and skipped, so one absent node cannot blank the dashboard.
  const $=selector=>document.querySelector(selector)||(console.warn('Staff dashboard: element not found',selector),document.createElement('div'));
  const lockIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 8h-1V6a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v10h14V10a2 2 0 0 0-2-2Zm-7-2a2 2 0 0 1 4 0v2h-4V6Zm3 9.7V18h-2v-2.3a2 2 0 1 1 2 0Z"/></svg>';
  // Keeps a section in place but replaces its data with a no-permission notice.
  function lock(element,title){
    if(!element)return;
    title=title||element.querySelector('.card-heading span:nth-of-type(2),.panel-header h2,h2,strong,small')?.textContent||'This section';
    element.removeAttribute('data-right');element.classList.add('is-locked');
    element.innerHTML=`<div class="locked-section" role="note">${lockIcon}<strong>${String(title).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</strong><p>You don't have permission to view this.</p></div>`;
  }
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const destinations={customers:'/UI-UX/staff/modules/customers/index.html',products:'/UI-UX/staff/modules/products/index.html',hr:'/UI-UX/staff/modules/human-resources/index.html',sales:'/UI-UX/staff/modules/sales/index.html',reports:'/UI-UX/staff/modules/reports/index.html'};
  const money=value=>'₱'+new Intl.NumberFormat('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value||0));
  async function api(path,options={}){const response=await fetch(path,{credentials:'same-origin',...options,headers:{'content-type':'application/json',...options.headers}});const result=await response.json();if(!response.ok)throw new Error(result.message||'The request failed.');return result.data;}
  function can(user,right){return user.rights?.[right.split('.')[0]+'.view']===true&&user.rights?.[right]===true;}
  function grouped(items,key){return Object.entries(items.reduce((result,item)=>{const label=item[key]||'Unspecified';result[label]=(result[label]||0)+1;return result;},{})).map(([label,value])=>({label,value}));}
  // Every payment term in a fixed order (COD to 90 days), so new terms show even at zero.
  const termOrder=[['COD','Cash on delivery'],['30D','30 days'],['45D','45 days'],['60D','60 days'],['90D','90 days']];
  function termMix(rows){const counts=rows.reduce((a,r)=>{a[r.payterm]=(a[r.payterm]||0)+1;return a;},{});const other=rows.filter(r=>!termOrder.some(([code])=>code===r.payterm)).length;return [...termOrder.map(([code,label])=>({label,value:counts[code]||0})),...(other?[{label:'Unspecified',value:other}]:[])];}
  function planMix(rows){const counts=rows.reduce((a,r)=>{const k=r.payment_terms==='Cash on delivery'?'COD':(String(r.payment_terms||'').match(/(\d+) days/)?.[1]||'')+'D';a[k]=(a[k]||0)+1;return a;},{});const other=rows.filter(r=>!r.payment_terms).length;return [...termOrder.map(([code,label])=>({label:code==='COD'?label:code.slice(0,-1)+'-day installment',value:counts[code]||0})),...(other?[{label:'Not recorded',value:other}]:[])];}
  function distribution(items,listSelector,donutSelector){const total=items.reduce((sum,item)=>sum+item.value,0),colors=['var(--gold)','var(--ocean)','var(--navy)','#62c4dc','#c98a2b','#9fb0b4'];let cursor=0;const stops=items.map((item,index)=>{const start=cursor;cursor+=item.value/(total||1)*100;return `${colors[index%colors.length]} ${start}% ${cursor}%`;});$(donutSelector).style.background=stops.length?`conic-gradient(${stops.join(',')})`:'rgba(7,62,87,.08)';$(listSelector).innerHTML=items.length?items.map((item,index)=>`<div><i style="--swatch:${colors[index%colors.length]}"></i><span>${escape(item.label)}</span><strong>${item.value}</strong><small>${Math.round(item.value/(total||1)*100)}%</small></div>`).join(''):'<p class="subtitle">No accessible records yet.</p>';}
  function horizontal(items,selector){const maximum=Math.max(1,...items.map(item=>item.value));$(selector).innerHTML=items.length?items.map(item=>`<div class="horizontal-bar"><span>${escape(item.label)}</span><strong>${item.value}</strong><i><b style="width:${item.value/maximum*100}%"></b></i></div>`).join(''):'<p class="subtitle">No accessible records yet.</p>';}
  function redirect(user){location.replace(user.workspace==='admin'?'/UI-UX/modules/dashboard/index.html':'/UI-UX/user/dashboard/index.html');}
  async function start(){
    try{
      const bundle=await api('/api/ui-dashboard-data'),user=bundle.user,records=bundle.records;
      if(user.workspace!=='staff'){redirect(user);return;}
      document.querySelectorAll('[data-right]').forEach(element=>{if(!element.dataset.right||can(user,element.dataset.right))return;if(element.matches('a.nav-icon'))element.remove();else lock(element);});
      $('.profile-copy strong').textContent=user.name;
      $('.profile-copy small').textContent=user.permission_role?.name||'Staff';
      $('.avatar').textContent=user.name.split(/\s+/).map(n=>n[0]).slice(0,2).join('');
      $('h1').textContent='Welcome back, '+user.name+'.';
      $('#staff-role-copy').textContent=(user.permission_role?.name||'Staff role')+' - only permitted modules and actions are shown.';
      const total=(items,key)=>items.reduce((sum,item)=>sum+Number(item[key]||0),0),salesTotal=total(records.sales,'total'),paymentsTotal=total(records.payments,'amount'),outstanding=total(records.sales,'balance'),activeEmployees=records.employees.filter(row=>!row.sepdate).length;
      const collectionRate=salesTotal?Math.min(100,paymentsTotal/salesTotal*100):0;
      if(can(user,'sales.view')){
        $('#metric-sales').textContent=money(salesTotal);$('#metric-sales-note').textContent=records.sales.length+' saved sales transactions';
        $('#metric-outstanding').textContent=money(outstanding);$('#metric-outstanding-note').textContent=records.payments.length+' payment records';
        const rate=salesTotal?Math.min(100,paymentsTotal/salesTotal*100):0;$('#collection-progress').style.width=rate+'%';$('#collection-note').textContent=Math.round(rate)+'% collected';$('#chart-total').textContent=money(salesTotal);
        const days=new Map();for(const row of records.sales){const date=String(row.salesdate||'').slice(0,10);if(date){const value=days.get(date)||{date,sales:0,payments:0};value.sales+=Number(row.total||0);days.set(date,value);}}for(const row of records.payments){const date=String(row.paydate||'').slice(0,10);if(date){const value=days.get(date)||{date,sales:0,payments:0};value.payments+=Number(row.amount||0);days.set(date,value);}}const series=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-7),maximum=Math.max(1,...series.flatMap(item=>[item.sales,item.payments]));$('#payment-chart').innerHTML=series.length?series.map(item=>`<div title="Sales ${money(item.sales)}; Payments ${money(item.payments)}"><span class="bar-pair"><i class="bar-sales" style="height:${item.sales?Math.max(8,item.sales/maximum*100):0}%"></i><i class="bar-payments" style="height:${item.payments?Math.max(8,item.payments/maximum*100):0}%"></i></span><small>${escape(item.date.slice(5))}</small></div>`).join(''):'<p class="subtitle">No sales activity is available yet.</p>';
      }
      if(can(user,'hr.view')){$('#metric-employees').textContent=activeEmployees;$('#metric-employees-note').textContent=records.employees.length+' total employees saved';$('#employee-total').textContent=records.employees.length+' staff';$('#department-total').textContent=records.departments.length+' depts';$('#job-total').textContent=records.jobs.length+' jobs';}
      if(can(user,'products.view')){$('#metric-products').textContent=records.products.length;$('#metric-products-note').textContent=records.prices.length+' price-history entries';$('#product-count').textContent=records.products.length+' products';$('#price-count').textContent=records.prices.length+' prices';}
      const actions=[['customers.add','Add customer',destinations.customers+'?action=add'],['products.add','Add product',destinations.products+'?action=add'],['sales.add','Record sale',destinations.sales+'?action=add'],['reports.view','Open reports',destinations.reports]].filter(([right])=>can(user,right));
      const actionIcons={'Add customer':'＋','Add product':'□','Record sale':'↗','Open reports':'▥'},actionCopy={'Add customer':'Create a customer record','Add product':'Create a product record','Record sale':'Start a new transaction','Open reports':'Review business results'};
      $('#staff-actions').insertAdjacentHTML('beforeend',actions.map(([,label,href])=>`<a class="quick-action" href="${href}"><span aria-hidden="true">${actionIcons[label]}</span><div><strong>${escape(label)}</strong><small>${actionCopy[label]}</small></div><b aria-hidden="true">→</b></a>`).join('')||'<p>No write actions are assigned to this role.</p>');
      const recent=[];
      if(can(user,'customers.view'))records.customers.slice(-3).reverse().forEach(row=>recent.push([row.custname||row.custno,'Customers',row.custno,row.updated_at]));
      if(can(user,'products.view'))records.products.slice(-3).reverse().forEach(row=>recent.push([row.description||row.prodcode,'Products',row.prodcode,row.updated_at]));
      if(can(user,'hr.view'))records.employees.slice(-3).reverse().forEach(row=>recent.push([[row.firstname,row.lastname].filter(Boolean).join(' ')||row.empno,'Human Resources',row.empno,row.updated_at]));
      if(can(user,'sales.view'))records.sales.slice(-3).reverse().forEach(row=>recent.push([row.transno,'Sales',row.custno||'Transaction',row.salesdate]));
      $('#staff-recent').innerHTML=recent.slice(0,8).map(([name,moduleName,reference,date])=>`<tr><td><strong>${escape(name)}</strong></td><td>${escape(moduleName)}</td><td>${escape(reference)}</td><td><span class="status status--success">Active</span></td><td>${escape(String(date||'—').slice(0,10))}</td></tr>`).join('');
      $('#staff-recent-empty').hidden=recent.length>0;
      const allowedGroups={operations:can(user,'customers.view')||can(user,'products.view')||can(user,'sales.view'),people:can(user,'hr.view'),finance:can(user,'sales.view')};
      document.querySelectorAll('[data-right-group]').forEach(tab=>{
        if(allowedGroups[tab.dataset.rightGroup])return;
        document.querySelector(`.dashboard-view[data-view="${tab.dataset.tab}"]`)?.remove();
        tab.remove();
      });
      document.querySelectorAll('#staff-dashboard-tabs button').forEach(button=>button.onclick=()=>{document.querySelectorAll('#staff-dashboard-tabs button').forEach(item=>{item.classList.toggle('is-active',item===button);item.setAttribute('aria-selected',String(item===button));});document.querySelectorAll('.dashboard-view[data-view]').forEach(section=>section.hidden=section.dataset.view!==button.dataset.tab);});
      if(allowedGroups.operations){
        if(!can(user,'customers.view')){lock(document.querySelector('[data-operation="customers"]'),'Customers');lock(document.querySelector('#customer-terms-panel'),'Account mix');}else{$('#operations-customers').textContent=records.customers.length;distribution(termMix(records.customers),'#terms-list','#terms-donut');}
        if(!can(user,'products.view')){lock(document.querySelector('[data-operation="products"]'),'Products');lock(document.querySelector('#product-units-panel'),'Product units');}else{$('#operations-products').textContent=records.products.length;horizontal(grouped(records.products,'unit'),'#unit-bars');}
        if(!can(user,'sales.view'))lock(document.querySelector('[data-operation="sales"]'),'Sales');else{$('#operations-sales').textContent=records.sales.length;distribution(planMix(records.sales),'#plans-list','#plans-donut');}
        $('#operations-table').innerHTML=recent.slice(0,8).map(([name,area,reference,date])=>`<tr><td><strong>${escape(name)}</strong></td><td>${escape(area)}</td><td>${escape(reference)}</td><td><span class="status status--success">Active</span></td><td>${escape(String(date||'—').slice(0,10))}</td></tr>`).join('');
      }
      if(allowedGroups.people){
        $('#people-total').textContent=records.employees.length;$('#people-active').textContent=activeEmployees;$('#people-departments').textContent=records.departments.length;
        distribution([{label:'Active',value:activeEmployees},{label:'Separated',value:Math.max(0,records.employees.length-activeEmployees)}],'#status-list','#status-donut');horizontal(grouped(records.employees,'gender'),'#gender-bars');
        $('#people-cards').innerHTML=records.employees.slice(0,6).map(row=>{const name=[row.firstname,row.lastname].filter(Boolean).join(' ')||row.empno,initials=[row.firstname?.[0],row.lastname?.[0]].filter(Boolean).join('');return `<a class="person-row" href="${destinations.hr}"><span>${escape(initials)}</span><div><strong>${escape(name)}</strong><small>Employee</small></div><b>${row.sepdate?'Separated':'Active'}</b></a>`;}).join('')||'<p class="subtitle">No accessible employee records yet.</p>';
      }
      if(allowedGroups.finance){
        $('#finance-sales').textContent=money(salesTotal);$('#finance-payments').textContent=money(paymentsTotal);$('#finance-outstanding').textContent=money(outstanding);$('#finance-rate').textContent=collectionRate.toFixed(1)+'% collected';$('#collection-rate-label').textContent=collectionRate.toFixed(1)+'%';$('#collection-gap').textContent=money(outstanding);$('#collection-donut').style.background=`conic-gradient(var(--gold) 0 ${collectionRate}%,rgba(7,62,87,.1) ${collectionRate}% 100%)`;
        const months=new Map();for(const row of records.payments){const month=String(row.paydate||'').slice(0,7);if(month)months.set(month,(months.get(month)||0)+Number(row.amount||0));}const monthly=[...months.entries()].sort().slice(-6),monthlyMax=Math.max(1,...monthly.map(([,value])=>value));$('#monthly-payment-chart').innerHTML=monthly.length?monthly.map(([label,value])=>`<div><strong>${money(value)}</strong><i style="height:${Math.max(10,value/monthlyMax*100)}%"></i><span>${escape(label)}</span></div>`).join(''):'<p class="subtitle">No accessible payments yet.</p>';
        $('#finance-table').innerHTML=records.payments.slice(-8).reverse().map(row=>`<tr><td><strong>${escape(row.orno)}</strong></td><td>${escape(row.transno)}</td><td>${money(row.amount)}</td><td><span class="status status--success">Received</span></td><td>${escape(String(row.paydate||'').slice(0,10))}</td></tr>`).join('');
      }
      const search=$('#dashboard-search');search.oninput=()=>{const query=search.value.trim().toLowerCase();document.querySelectorAll('tbody tr,.person-row').forEach(item=>item.hidden=!!query&&!item.textContent.toLowerCase().includes(query));};
      const notices=[];if(can(user,'products.view')){const missing=records.products.filter(row=>row.current_price===null||row.current_price===undefined).length;if(missing)notices.push(`${missing} product${missing===1?'':'s'} without a current price.`);}if(can(user,'sales.view')&&outstanding>0)notices.push(`${money(outstanding)} remains outstanding.`);if(can(user,'hr.view')&&!records.employees.length)notices.push('No employee records are currently available.');const notifications=$('#staff-notifications'),notificationButton=$('#notifications-button');$('#staff-notification-list').innerHTML=notices.length?notices.map(text=>`<p>${escape(text)}</p>`).join(''):'<p>No new items need your attention.</p>';notificationButton.querySelector('.notification-dot').hidden=!notices.length;notificationButton.onclick=()=>{notifications.hidden=!notifications.hidden;notificationButton.setAttribute('aria-expanded',String(!notifications.hidden));};
      $('#profile-button').onclick=()=>location.assign('/UI-UX/staff/profile/index.html');
      $('#staff-logout').onclick=async()=>{await api('/api/auth/logout',{method:'POST'});location.replace('/UI-UX/index.html');};
      $('#staff-menu').onclick=e=>{const open=$('#sidebar').classList.toggle('is-open');e.currentTarget.setAttribute('aria-expanded',String(open));};
      workspace.hidden=false;app.setAttribute('aria-busy','false');
    }catch(error){console.error(error);$('#toast').textContent=error.message;$('#toast').classList.add('is-visible');app.setAttribute('aria-busy','false');}
  }
  start();
})();

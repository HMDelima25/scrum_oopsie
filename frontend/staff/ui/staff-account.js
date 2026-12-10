(() => {
  const app=document.querySelector('#app');
  const {card, security, tabs: bindTabs}=window.HopeProfile;
  const admin=document.body.dataset.workspace==='admin';
  const profilePath=admin?'/UI-UX/modules/profile/index.html':'/UI-UX/staff/profile/index.html';
  // One "My Profile" page with three in-page tabs. /staff/access and /staff/security open the same page on that tab.
  const tabs=[['account','My account'],['access','Access'],['security','Security']].filter(([key])=>!admin||key!=='security');
  const fromPage={profile:'account',access:'access',security:'security'}[document.body.dataset.page]||'account';
  const requested=new URLSearchParams(location.search).get('tab');
  let tab=tabs.some(([key])=>key===requested)?requested:fromPage;
  const labels={customers:'Customers',products:'Products',hr:'Human Resources',sales:'Sales',reports:'Reports'};
  const icons={dashboard:'<path d="M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z"/>',customers:'<path d="M16 11c2 0 3-1.3 3-3s-1-3-3-3-3 1.3-3 3 1 3 3 3ZM8 11c2 0 3-1.3 3-3S10 5 8 5 5 6.3 5 8s1 3 3 3Zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13Z"/>',products:'<path d="m21 8-9-5-9 5v8l9 5 9-5V8Zm-9-2.7L17.8 8 12 10.8 6.2 8 12 5.3ZM5 9.6l6 3v5.8l-6-3V9.6Z"/>',hr:'<path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-5 0-9 2.5-9 5.5V22h18v-2.5c0-3-4-5.5-9-5.5Z"/>',sales:'<path d="M3 3h2l2.4 11.2A2 2 0 0 0 9.4 16H18a2 2 0 0 0 1.9-1.4L22 8H7L6.6 6H3V3Z"/>',reports:'<path d="M4 20V10h4v10H4Zm6 0V4h4v16h-4Zm6 0v-7h4v7h-4Z"/>',logout:'<path d="M10 3H4v18h6v-2H6V5h4V3Zm5.6 4.6L14.2 9l2 2H9v2h7.2l-2 2 1.4 1.4L20 12l-4.4-4.4Z"/>'};
  const icon=key=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg>`;
  // The sidebar only lists pages the admin has granted through the role's permissions.
  const modules=[['dashboard','Dashboard','dashboard',null],['customers','Customers','customers','customers.view'],['products','Products','products','products.view'],['hr','Human Resources','human-resources','hr.view'],['sales','Sales','sales','sales.view'],['reports','Reports','reports','reports.view']];
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function api(path,options={}){const response=await fetch(path,{credentials:'same-origin',...options,headers:{'content-type':'application/json',...options.headers}});const result=await response.json();if(!response.ok){if(response.status===401)location.replace('/UI-UX/index.html');throw new Error(result.message||'The request failed.');}return result.data;}
  const row=(label,value)=>`<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`;
  function content(user){
    const role=user.role==='superadmin'?'Superadmin':user.permission_role?.name||(admin?'Admin':'Staff');
    if(tab==='account'){
      const values=[['Name',user.name],['Email',user.email],['Username',user.username||'Not set'],['Business role',role],['Account status',String(user.status||'').replace(/^./,c=>c.toUpperCase())]];
      const actions=admin&&user.email?'<a class="portal-save-button" href="/api/auth/google?link=1">Link Google</a>':'';
      return card('account','Your account',`<dl class="portal-details">${values.map(([label,value])=>row(label,value)).join('')}</dl><p class="profile-note">Contact an administrator to update protected account details.</p>`,actions);
    }
    if(tab==='access'){
      const groups={};
      for(const [right,allowed] of Object.entries(user.rights||{})){
        if(!allowed)continue;
        const module=right.split('.')[0];
        (groups[module]??=[]).push(right.slice(module.length+1).replace(/([A-Z])/g,' $1'));
      }
      const permissions=Object.entries(groups).map(([module,rights])=>`<section><h3>${escape(labels[module]||module)}</h3><dl class="portal-details">${row('Permissions',rights.join(', '))}</dl></section>`).join('');
      const description=user.role==='superadmin'?'Full access to HOPE ERP.':user.permission_role?.description||'Permissions assigned specifically to this account.';
      return card('access',escape(role),`<p class="profile-note">${escape(description)}</p><div class="profile-permission-groups">${permissions||(user.role==='superadmin'?'':'<p>No operational permissions are currently assigned.</p>')}</div>`);
    }
    return security();
  }
  const logout=async()=>{await api('/api/auth/logout',{method:'POST'});location.replace('/UI-UX/index.html');};
  function paint(user){
    const tabList=document.querySelector('#account-tabs');
    tabList.innerHTML=tabs.map(([key,label])=>`<button type="button" role="tab" id="account-tab-${key}" data-tab="${key}" aria-controls="account-panel">${label}</button>`).join('');
    const panel=document.querySelector('#account-panel');
    bindTabs(tabList,tab,key=>{
      tab=key;
      panel.setAttribute('aria-labelledby','account-tab-'+key);
      panel.innerHTML=content(user);
      panel.querySelector('[data-profile-logout]')?.addEventListener('click',logout);
      history.replaceState(null,'',profilePath+(key==='account'?'':'?tab='+key));
    });
  }
  async function start(){try{
    const user=await api('/api/auth/me');if(user.workspace!==document.body.dataset.workspace){location.replace('/UI-UX/index.html');return;}
    const initials=user.name.split(/\s+/).map(name=>name[0]).slice(0,2).join('');
    const workspaceRoot=admin?'/UI-UX/modules/':'/UI-UX/staff/modules/';
    const workspaceLabel=admin?'Administrator':'Staff ERP';
    const nav=modules.filter(([, , ,right])=>!right||user.rights?.[right]===true).map(([key,label,path])=>`<a class="nav-icon" href="${workspaceRoot}${path}/index.html" aria-label="${label}">${icon(key)}<span>${label}</span></a>`).join('')+(admin?[
      ['user-management','User Management','hr'],
    ].map(([page,label,key])=>`<a class="nav-icon" href="${workspaceRoot}${page}/index.html" aria-label="${label}">${icon(key)}<span>${label}</span></a>`).join(''):'');
    app.innerHTML=`<aside class="sidebar" id="sidebar" aria-label="${admin?'Admin':'Staff'} navigation"><button class="brand-toggle" id="sidebar-toggle" type="button" aria-label="Expand navigation" aria-expanded="false"><span class="brand-symbol" aria-hidden="true"><i></i><i></i><i></i></span><span class="brand-title"><strong>HOPE, Inc.</strong><small>${workspaceLabel}</small></span></button><nav class="sidebar-nav">${nav}</nav><div class="sidebar-bottom"><button class="nav-icon nav-icon--danger" id="staff-account-logout" type="button" aria-label="Sign out">${icon('logout')}<span>Sign out</span></button><a class="profile-button is-active" id="profile-button" href="${profilePath}" aria-label="My Profile" aria-current="page"><span class="avatar">${escape(initials)}</span><span class="profile-copy"><strong>${escape(user.name)}</strong><small>${escape(user.permission_role?.name||(admin?'Admin':'Staff'))}</small></span></a></div></aside><section class="workspace profile-page"><header class="portal-welcome topbar"><div><p class="eyebrow">${admin?'Administrator workspace':'Staff workspace'}</p><h1>My Profile</h1><p class="portal-subtitle">${admin?'View your account details and access.':'View your account details, access, and security options.'}</p></div><button class="icon-button mobile-menu" id="staff-account-menu" type="button" aria-label="Open navigation" aria-expanded="false"><span></span><span></span></button></header><div class="account-tabs" id="account-tabs" role="tablist" aria-label="My Profile"></div><main class="staff-account" id="account-panel" role="tabpanel"></main></section>`;
    paint(user);
    document.querySelector('#staff-account-logout').onclick=logout;
    document.querySelector('#sidebar-toggle').onclick=e=>{const open=document.querySelector('#sidebar').classList.toggle('is-expanded');app.classList.toggle('sidebar-expanded',open);e.currentTarget.setAttribute('aria-expanded',String(open));};
    document.querySelector('#staff-account-menu').onclick=e=>{const open=document.querySelector('#sidebar').classList.toggle('is-open');e.currentTarget.setAttribute('aria-expanded',String(open));};
    app.setAttribute('aria-busy','false');
  }catch(error){app.innerHTML=`<section class="workspace"><article class="panel"><h1>Account unavailable</h1><p>${escape(error.message)}</p><a href="/UI-UX/index.html">Return to sign in</a></article></section>`;app.setAttribute('aria-busy','false');}}
  start();
})();

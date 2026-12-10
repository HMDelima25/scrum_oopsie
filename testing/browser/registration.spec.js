const {test,expect}=require('@playwright/test');
test('Create Account stays open after drag-selecting text past the form edge',async({page})=>{
 await page.goto('/UI-UX/index.html');
 await page.locator('#create-account').click();
 const dialog=page.locator('#create-dialog');
 await expect(dialog).toBeVisible();
 const input=page.locator('#first-name');
 await input.fill('Selectable text');
 const box=await input.boundingBox();
 await page.mouse.move(box.x+box.width-4,box.y+box.height/2);
 await page.mouse.down();
 await page.mouse.move(4,4,{steps:5});
 await page.mouse.up();
 await expect(dialog).toBeVisible();
});
test('Create Account fields remain interactive without closing the prompt',async({page})=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/UI-UX/index.html');
 await page.locator('#create-account').click();
 const dialog=page.locator('#create-dialog');
 await expect(dialog).toBeVisible();
 await expect(page.locator('#create-form')).toHaveAttribute('autocomplete','off');
 await expect(page.locator('#create-password')).toHaveAttribute('autocomplete','off');
 await expect(page.locator('#confirm-password')).toHaveAttribute('autocomplete','off');
 for(const id of ['first-name','last-name','create-email','create-username','create-password','confirm-password']){
  await page.locator('#'+id).click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('#'+id)).toBeFocused();
 }
 await page.locator('#create-password').fill('Visible-password-123!');
 await dialog.getByRole('button',{name:'Show password',exact:true}).click();
 await expect(page.locator('#create-password')).toHaveAttribute('type','text');
 await expect(page.locator('#confirm-password')).toHaveAttribute('type','password');
 await dialog.getByRole('button',{name:'Show confirm password',exact:true}).click();
 await expect(page.locator('#confirm-password')).toHaveAttribute('type','text');
 await dialog.getByRole('button',{name:'Hide password',exact:true}).click();
 await dialog.getByRole('button',{name:'Hide confirm password',exact:true}).click();
 await expect(page.locator('#create-password')).toHaveAttribute('type','password');
 await expect(page.locator('#confirm-password')).toHaveAttribute('type','password');
 expect(errors).toEqual([]);
});
for (const mobile of [false,true]) test(`Email registration verification ${mobile?'mobile':'desktop'}`,async({page,request})=>{
 await request.post('/_test/reset');
 if(mobile) await page.setViewportSize({width:390,height:844});
 await page.goto('/UI-UX/index.html');await page.locator('#create-account').click();
 const fonts=await page.evaluate(()=>[
  getComputedStyle(document.querySelector('#account-type')).fontFamily,
  getComputedStyle(document.querySelector('#first-name')).fontFamily,
  getComputedStyle(document.querySelector('#account-type')).color,
 ]);
 expect(fonts[0]).toBe(fonts[1]);
 expect(fonts[2]).not.toBe('rgb(7, 19, 26)');
 await page.locator('#account-type').selectOption('customer');
 for(const [id,value] of Object.entries({'first-name':'Email','last-name':'Owner','create-email':'verify@example.test','create-username':'verify-owner','create-password':'Strong-password-123','confirm-password':'Strong-password-123'})) await page.locator('#'+id).fill(value);
 await page.locator('#account-terms').check();await page.locator('#create-form button[type=submit]').click();
 await expect(page.getByRole('group',{name:'Six-digit registration verification code'})).toBeVisible();
 await expect(page.locator('#registration-resend')).toBeDisabled();
 const {code}=await (await request.get('/_test/registration-code')).json();
 await page.locator('#registration-digit-1').fill(code);await page.locator('#registration-verify').click();
 await expect(page.locator('#create-message')).toContainText('awaiting Superadmin approval');
 expect((await page.request.get('/api/auth/me')).status()).toBe(401);
});

test('Approved customer waits for linking before reaching customer portal pages',async({page,request})=>{
 await request.post('/_test/reset');
 await page.goto('/UI-UX/index.html');await page.locator('#create-account').click();
 await page.locator('#account-type').selectOption('customer');
 for(const [id,value] of Object.entries({'first-name':'Link','last-name':'Pending','create-email':'linking@example.test','create-username':'linking-owner','create-password':'Strong-password-123','confirm-password':'Strong-password-123'})) await page.locator('#'+id).fill(value);
 await page.locator('#account-terms').check();await page.locator('#create-form button[type=submit]').click();
 await expect(page.getByRole('group',{name:'Six-digit registration verification code'})).toBeVisible();
 const {code}=await (await request.get('/_test/registration-code')).json();
 expect(code).toMatch(/^\d{6}$/);
 await page.locator('#registration-digit-1').fill(code);await page.locator('#registration-verify').click();
 await expect(page.locator('#create-message')).toContainText('customer record');
 expect((await request.post('/_test/approve-registration',{data:{email:'linking@example.test'}})).status()).toBe(200);
 await page.locator('#create-close').click();
 await page.locator('#email').fill('linking@example.test');
 await page.locator('#password').fill('Strong-password-123');
 await page.locator('#login-form button[type=submit]').click();
 await expect(page).toHaveURL(/\/UI-UX\/index\.html$/);
 await expect(page.locator('#login-success-title')).toHaveText('Customer record linking in progress');
 await expect(page.locator('#login-success-description')).toContainText('Portal access will be available');
 const portalResponse=await page.request.get('/customer/index.html',{maxRedirects:0});
 expect(portalResponse.status()).toBe(403);
 expect(await portalResponse.text()).toContain('links your active customer record');
 const response=await page.evaluate(async()=>{const r=await fetch('/api/customers');return {status:r.status,body:await r.json()};});
 expect(response.status).toBe(403);
 expect(response.body.message).toContain('awaiting customer-record linking');
 await page.locator('#login-success-close').click();
 expect((await request.post('/_test/link-registration',{data:{email:'linking@example.test'}})).status()).toBe(200);
 await Promise.all([
  page.waitForResponse(response => response.url().endsWith('/api/auth/me') && response.ok()),
  page.goto('/UI-UX/index.html'),
 ]);
 await expect(page.locator('#login-form')).toBeVisible();
 await expect(page).toHaveURL(/\/UI-UX\/index\.html$/);
 await page.locator('#email').fill('linking@example.test');
 await page.locator('#password').fill('Strong-password-123');
 await page.locator('#login-form button[type=submit]').click();
 await expect(page).toHaveURL(/\/customer\/index\.html$/);
 await expect(page.locator('.portal-nav a[aria-current="page"]')).toHaveText('Home');
 await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded','false');
 await page.locator('#sidebar-toggle').click();
 await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded','true');
 await page.reload();
 await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded','true');
 await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
 await expect(page.locator('#sidebar').getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);
 await expect(page.locator('.portal-nav').getByRole('link',{name:'My account'})).toHaveCount(0);
 await expect(page.locator('#portal-status')).toContainText('linked to an active customer record');
 const fontFamilies=await page.evaluate(()=>[
  getComputedStyle(document.querySelector('.portal-nav')).fontFamily,
  getComputedStyle(document.body).fontFamily,
  getComputedStyle(document.querySelector('#portal-title')).fontFamily,
 ]);
 expect(fontFamilies[0]).toBe(fontFamilies[1]);
 expect(fontFamilies[2]).toContain('Manrope');
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'Open navigation'}).click();
 await expect(page.getByRole('button',{name:'Close navigation'})).toHaveAttribute('aria-expanded','true');
 const hasHorizontalOverflow=await page.evaluate(()=>[
  document.documentElement,
  document.querySelector('.portal-sidebar'),
  document.querySelector('.portal-page'),
 ].some(element=>element.scrollWidth>element.clientWidth));
 expect(hasHorizontalOverflow).toBe(false);
 await page.keyboard.press('Escape');
 await expect(page.getByRole('button',{name:'Open navigation'})).toHaveAttribute('aria-expanded','false');
 await page.setViewportSize({width:1280,height:800});
 await page.getByRole('link',{name:'Wallet',exact:true}).click();
 await expect(page.locator('#wallet-balance')).toHaveText('$0.00');
 await expect(page.locator('#wallet-due')).toHaveText('Nothing due');
 await page.getByRole('link',{name:'History',exact:true}).click();
 await expect(page).toHaveURL(/\/customer\/wallet\.html\?tab=history$/);
 await expect(page.locator('#sales-empty')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 await page.getByRole('link',{name:'Bills and payments',exact:true}).click();
 await expect(page).toHaveURL(/\/customer\/wallet\.html\?tab=bills$/);
 await expect(page.locator('#customer-outstanding-balance')).toHaveText('$0.00');
 await expect(page.locator('#payments-empty')).toBeVisible();
 await expect(page.locator('#wallet-upcoming-status')).toHaveText('No upcoming payments.');
 await page.getByRole('link',{name:'History',exact:true}).click();
 expect((await request.post('/_test/seed-customer-sale',{data:{email:'linking@example.test'}})).status()).toBe(200);
 await page.reload();
 await expect(page.locator('.portal-sale-row')).toContainText('TR880001');
 await expect(page.locator('.portal-sale-row')).toContainText('Portal Test Item');
 await expect(page.locator('.portal-sale-row .shop-image-artwork')).toHaveCSS('background-image', /shop-models-1\.png/);
 await expect(page.locator('.portal-sale-row [data-product-code="BS001A"] .shop-image-artwork')).toHaveCSS('background-position', '66.6667% 0%');
 await expect(page.locator('.portal-sale-row')).toContainText('$20.00');
 await page.locator('.portal-sale-row').click();
 await expect(page).toHaveURL(/\/customer\/sale\.html\?transno=TR880001$/);
 await expect(page.locator('#sale-number')).toHaveText('TR880001');
 await expect(page.locator('#sale-items')).toContainText('Portal Test Item');
 await expect(page.locator('#sale-items')).toContainText('$20.00');
 await expect(page.locator('#sale-paid')).toHaveText('$7.50');
 await expect(page.locator('#sale-balance')).toHaveText('$12.50');
 await expect(page.locator('#sale-payments')).toContainText('OR880001');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 await page.getByRole('link',{name:'Back to history'}).click();
 await expect(page).toHaveURL(/\/customer\/wallet\.html\?tab=history$/);
 await page.getByRole('link',{name:'My account'}).click();
 await expect(page).toHaveURL(/\/customer\/account\.html$/);
 await page.getByRole('link',{name:'Wallet',exact:true}).click();
 await expect(page.locator('#wallet-balance')).toHaveText('$12.50');
 await expect(page.locator('#wallet-due')).toHaveText('Dec 1, 2026');
 await expect(page.locator('#wallet-purchases')).toContainText('TR880001');
 await expect(page.locator('#wallet-spend-chart')).toContainText('$20.00');
 await expect(page.locator('#wallet-spend-chart')).toContainText('$12.50 unpaid');
 await expect(page.getByText('Cash in wallet',{exact:true})).toHaveCount(0);
 await page.getByRole('link',{name:'Bills and payments',exact:true}).click();
 await expect(page).toHaveURL(/\/customer\/wallet\.html\?tab=bills$/);
 await expect(page.locator('#customer-outstanding-balance')).toHaveText('$12.50');
 const upcoming = page.locator('#wallet-upcoming-list');
 await expect(upcoming).toContainText('TR880001');
 await expect(upcoming).toContainText('Dec 1, 2026');
 await expect(upcoming).toContainText('$12.50');
 await expect(page.locator('#customer-payments')).toContainText('OR880001');
 await expect(page.locator('#customer-payments')).toContainText('TR880001');
 await expect(page.locator('.portal-recorded-note')).toContainText('not estimated in your browser');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 await page.getByRole('link',{name:'My account'}).click();
 await expect(page).toHaveURL(/\/customer\/account\.html$/);
 await expect(page.locator('#account-name')).toHaveText('Link Pending');
 await expect(page.locator('#profile-customer-name')).toHaveText('Browser Customer');
 await expect(page.locator('#profile-button')).toHaveAttribute('aria-current','page');
 const profileTabs = page.getByRole('tablist', { name: 'My Profile' });
 await expect(profileTabs.getByRole('tab')).toHaveText(['My account', 'Security']);
 await profileTabs.getByRole('tab', { name: 'Security' }).click();
 await expect(page.getByRole('heading', { name: 'Password and sign-in' })).toBeVisible();
 await expect(page.getByRole('link', { name: 'Reset password' })).toHaveAttribute('href', '/UI-UX/index.html?recovery=1');
 await profileTabs.getByRole('tab', { name: 'My account' }).click();
 await expect(page.getByRole('heading', { name: 'Your customer account' })).toBeVisible();
 await expect(page.locator('#profile-address')).toBeHidden();
 await expect(page.locator('#profile-save')).toBeHidden();
 await expect(page.locator('#profile-address-value')).toHaveText('Not provided');
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await expect(page.locator('#profile-address')).toHaveValue('');
 await page.locator('#profile-save').click();
 await expect(page.locator('#profile-address-error')).toHaveText('Please enter your address.');
 await page.locator('#profile-address').fill('120 Customer Portal Way');
 await page.route('**/api/customer/profile',async route=>{
  if(route.request().method()==='PATCH') return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({status:'error',message:'Address update is unavailable.'})});
  return route.continue();
 });
 await page.locator('#profile-save').click();
 await expect(page.locator('#profile-save-status')).toHaveText('Address update is unavailable.');
 await expect(page.locator('#profile-save-status')).toHaveAttribute('data-state','error');
 await page.unroute('**/api/customer/profile');
 await page.locator('#profile-save').click();
 await expect(page.locator('#profile-save-status')).toHaveText('Your address has been saved.');
 await expect(page.locator('#profile-save-status')).toHaveAttribute('data-state','success');
 await page.reload();
 await expect(page.locator('#profile-address-value')).toHaveText('120 Customer Portal Way');
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await page.locator('#profile-address').fill('Unsaved address');
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(page.locator('#profile-address-value')).toHaveText('120 Customer Portal Way');
 await page.getByRole('link',{name:'Shop',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('.shop-card').filter({hasText:'Portal Test Item'})).toBeVisible();
 for (const sheet of [1, 2, 3, 4])
  expect((await page.request.get(`/frontend/customer/shop-models-${sheet}.png`)).ok()).toBe(true);
 await expect(page.locator('.shop-card').filter({hasText:'Portal Test Item'}).locator('.shop-image-artwork')).toHaveCSS('background-image', /shop-models-1\.png/);
 expect(await page.locator('.portal-page').evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
 await page.locator('.shop-card').filter({hasText:'Portal Test Item'}).click();
 await expect(page.locator('#product-price')).toHaveText('$10.00');
 await expect(page.locator('#product-image .shop-image-artwork')).toHaveCSS('background-image', /shop-models-1\.png/);
 await page.getByRole('button',{name:'Buy',exact:true}).click();
 await expect(page.locator('#order-product-name')).toHaveText('Portal Test Item');
 await expect(page.locator('#order-product-image .shop-image-artwork')).toHaveCSS('background-image', /shop-models-1\.png/);
 await page.getByRole('spinbutton',{name:'Quantity',exact:true}).fill('3');
 await expect(page.locator('#order-total')).toHaveText('$30.00');
 await page.getByRole('button',{name:'Place an order',exact:true}).click();
 const saleLink=page.locator('#order-confirmation a');
 await expect(saleLink).toHaveText(/View sale TR\d{6}/);
 const transaction=(await saleLink.textContent()).split(' ').at(-1);
 await saleLink.click();
 await expect(page.locator('#sale-number')).toHaveText(transaction);
 await expect(page.locator('#sale-items')).toContainText('Portal Test Item');
 await page.setViewportSize({width:1280,height:800});
 await page.getByRole('link',{name:'Wallet',exact:true}).click();
 await page.getByRole('link',{name:'History',exact:true}).click();
 await expect(page.locator('.portal-sale-row').filter({hasText:transaction})).toContainText('$30.00');
 const catalogue = Array.from({length: 30}, (_, index) => ({
  prodcode: String(index).padStart(6, '0'), description: `Scrolling product ${index + 1}`, unit: 'ea', unitprice: 10,
 }));
 const drives = ['Toshiba Canvio 1 TB', 'WD Ultra 1TB', 'Seagate Barracuda 1TB', 'Transcend 1 TB'];
 drives.forEach((description, index) => {
  catalogue[index] = {prodcode: `AD000${index + 1}`, description, unit: 'ea', unitprice: 10, image_tile: 0};
 });
 await page.route('**/api/customer/shop?*', async route => {
  const params = new URL(route.request().url()).searchParams;
  const offset = Number(params.get('offset'));
  const size = Number(params.get('limit'));
  await route.fulfill({json:{data:catalogue.slice(offset, offset + size),count:catalogue.length}});
 });
 await page.getByRole('link',{name:'Shop',exact:true}).click();
 await expect(page.locator('.shop-card')).toHaveCount(24);
 const positions = ['0% 0%', '33.3333% 0%', '66.6667% 0%', '100% 0%'];
 for (let index = 0; index < drives.length; index++) {
  const art = page.locator(`[data-product-code="AD000${index + 1}"] .shop-image-artwork`);
  await expect(art).toHaveCSS('background-image', /shop-models-1\.png/);
  await expect(art).toHaveCSS('background-position', positions[index]);
 }
 await page.locator('.shop-card').last().scrollIntoViewIfNeeded();
 await expect(page.locator('.shop-card')).toHaveCount(30);
 await expect(page.getByRole('button',{name:'Load more products'})).toHaveCount(0);
});

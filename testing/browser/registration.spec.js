const {test,expect}=require('@playwright/test');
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
 await expect(page.locator('#registration-code')).toBeVisible();
 await expect(page.locator('#registration-resend')).toBeDisabled();
 const {code}=await (await request.get('/_test/registration-code')).json();
 await page.locator('#registration-code').fill(code);await page.locator('#registration-verify').click();
 await expect(page.locator('#create-message')).toContainText('awaiting Superadmin approval');
 expect((await page.request.get('/api/auth/me')).status()).toBe(401);
});

test('Approved customer is routed to the customer portal and cannot access business data before linking',async({page,request})=>{
 await request.post('/_test/reset');
 await page.goto('/UI-UX/index.html');await page.locator('#create-account').click();
 await page.locator('#account-type').selectOption('customer');
 for(const [id,value] of Object.entries({'first-name':'Link','last-name':'Pending','create-email':'linking@example.test','create-username':'linking-owner','create-password':'Strong-password-123','confirm-password':'Strong-password-123'})) await page.locator('#'+id).fill(value);
 await page.locator('#account-terms').check();await page.locator('#create-form button[type=submit]').click();
 await expect(page.locator('#registration-code')).toBeVisible();
 const {code}=await (await request.get('/_test/registration-code')).json();
 expect(code).toMatch(/^\d{6}$/);
 await page.locator('#registration-code').fill(code);await page.locator('#registration-verify').click();
 await expect(page.locator('#create-message')).toContainText('customer record');
 expect((await request.post('/_test/approve-registration',{data:{email:'linking@example.test'}})).status()).toBe(200);
 await page.locator('#create-close').click();
 await page.locator('#email').fill('linking@example.test');
 await page.locator('#password').fill('Strong-password-123');
 await page.locator('#login-form button[type=submit]').click();
 await expect(page).toHaveURL(/\/customer\/index\.html$/);
 await expect(page.locator('#account-title')).toHaveText('Customer record linking in progress');
 await expect(page.locator('#portal-status')).toContainText('before customer information is available');
 const response=await page.evaluate(async()=>{const r=await fetch('/api/customers');return {status:r.status,body:await r.json()};});
 expect(response.status).toBe(403);
 expect(response.body.message).toContain('awaiting customer-record linking');
});

'use strict';
// Normal product Update on an explicitly disposable staging draft only.
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const session=JSON.parse(fs.readFileSync(process.env.PPG_SESSION_FILE));
const output=process.env.PPG_OUTPUT;
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/sbin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1100}});await context.addCookies(session.cookies);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack));
  await page.route('**/admin-ajax.php',route=>{const data=route.request().postData()||'';if(/action=ppg_(ai|wan)/.test(data))return route.abort();return route.continue();});
  await page.goto('https://portare.up.railway.app/wp-admin/post.php?post='+session.id+'&action=edit',{waitUntil:'networkidle',timeout:90000});
  assert.equal(await page.locator('#title').inputValue(),'Temporary gallery fit QA');
  const open=async()=>{await page.locator('.product_data_tabs a[href="#ppg_product_panel"]').click();await page.locator('.ppg-admin-row').first().waitFor({state:'visible'});};
  const row=id=>page.locator('.ppg-admin-row[data-id="'+id+'"]');
  const fit=id=>row(id).locator('select[name$="[fit]"]');
  const bg=id=>row(id).locator('select[name$="[fit_background]"]');
  const save=async()=>{
   // Keep it a private draft. Never click Publish on the QA product.
   await Promise.all([page.waitForNavigation({waitUntil:'networkidle',timeout:90000}),page.locator('#save-post').click()]);
   await open();
  };
  await open();
  for(const id of [15625,11188,14836]){assert.equal(await fit(id).inputValue(),'cover');assert.equal(await bg(id).inputValue(),'blur');assert.equal(await row(id).locator('.ppg-fit-background').isVisible(),false);}
  assert.equal(await page.locator('#original_post_status').inputValue(),'draft');
  await fit(15625).selectOption('contain');await fit(14836).selectOption('contain');
  await bg(15625).selectOption('white');await bg(14836).selectOption('black');
  await fit(15625).selectOption('cover');assert.equal(await row(15625).locator('.ppg-fit-background').isVisible(),false);assert.equal(await bg(15625).isEnabled(),true);
  await fit(15625).selectOption('contain');assert.equal(await bg(15625).inputValue(),'white');
  await row(15625).locator('input[name$="[x]"]').fill('17');
  await row(15625).locator('input[name$="[y]"]').fill('81');
  await row(15625).locator('input[name$="[zoom]"]').fill('160');
  await row(14836).locator('.ppg-up').click();
  const state=await page.locator('.ppg-admin-row').evaluateAll(rows=>rows.map(r=>({id:r.dataset.id,fit:r.querySelector('select[name$="[fit]"]').value,name:r.querySelector('select[name$="[fit]"]').name})));
  assert.deepEqual(state.map(r=>r.id),['15625','14836','11188']);
  assert.deepEqual(state.map(r=>r.fit),['contain','contain','cover']);
  assert.deepEqual(state.map(r=>r.name),['ppg_slides[0][fit]','ppg_slides[1][fit]','ppg_slides[2][fit]']);
  await save();
  for(const [id,value] of [[15625,'contain'],[14836,'contain'],[11188,'cover']])assert.equal(await fit(id).inputValue(),value);
  assert.deepEqual(await page.locator('.ppg-admin-row').evaluateAll(rows=>rows.map(r=>r.dataset.id)),['15625','14836','11188']);
  assert.equal(await row(15625).locator('input[name$="[zoom]"]').inputValue(),'160');
  assert.equal(await bg(15625).inputValue(),'white');assert.equal(await bg(14836).inputValue(),'black');assert.equal(await bg(11188).inputValue(),'blur');
  const bgNames=await page.locator('.ppg-admin-row select[name$="[fit_background]"]').evaluateAll(es=>es.map(e=>e.name));assert.deepEqual(bgNames,['ppg_slides[0][fit_background]','ppg_slides[1][fit_background]','ppg_slides[2][fit_background]']);
  await row(15625).screenshot({path:path.join(output,'editor-fit.png')});
  await fit(15625).selectOption('cover');await bg(14836).selectOption('blur');await save();
  assert.equal(await fit(15625).inputValue(),'cover');assert.equal(await fit(14836).inputValue(),'contain');
  assert.equal(await bg(15625).inputValue(),'white');assert.equal(await row(15625).locator('.ppg-fit-background').isVisible(),false);assert.equal(await bg(14836).inputValue(),'blur');
  for(const [field,value] of [['x','17'],['y','81'],['zoom','160']])assert.equal(await row(15625).locator('input[name$="['+field+']"]').inputValue(),value);
  assert.equal(await page.locator('#original_post_status').inputValue(),'draft');
  fs.writeFileSync(path.join(output,'admin-errors.json'),JSON.stringify(errors,null,2));assert.deepEqual(errors,[]);
  console.log('PASS real editor: blur/white/black defaults and saved choices, conditional control visibility, retained hidden preference, reordering/key alignment, two Save Draft/reload cycles, retained focus/zoom, draft not published, no JS exceptions');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

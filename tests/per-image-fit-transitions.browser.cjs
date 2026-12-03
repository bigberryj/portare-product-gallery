'use strict';
// Browser-local data overrides only: no product or network response mutations.
const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/sbin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const p=await b.newPage({viewport:{width:1440,height:1000}});
  await p.goto('https://portare.up.railway.app/product/the-portable-folding-kings-table/',{waitUntil:'networkidle'});
  await p.waitForSelector('.ppg-initialized');
  await p.evaluate(()=>{const r=document.querySelector('.ppg'),n=r.querySelector('.ppg-data'),d=JSON.parse(n.textContent);window.PortareProductGallery.destroy(r);d.slides[1].fit='contain';d.slides[1].x=17;d.slides[1].y=81;d.slides[1].zoom=160;n.textContent=JSON.stringify(d);r.dataset.duration='1500';window.PortareProductGallery.init(r);});
  const select=async i=>{await p.locator('.ppg').first().locator('.ppg-thumb').nth(i).focus();await p.keyboard.press('Enter');await p.waitForFunction(i=>document.querySelector('.ppg [data-index="'+i+'"]').getAttribute('aria-pressed')==='true',i);};
  await select(1);
  assert.equal(await p.locator('.ppg').first().locator('.ppg-main-image').evaluate(i=>getComputedStyle(i).objectFit),'contain');
  assert.equal(await p.locator('.ppg').first().locator('.ppg-main-image').evaluate(i=>getComputedStyle(i).transform),'none');
  await p.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
  await select(2);
  assert.equal(await p.locator('.ppg-outgoing-image').evaluate(i=>getComputedStyle(i).objectFit),'contain');
  assert.equal(await p.locator('.ppg-outgoing-image').evaluate(i=>getComputedStyle(i).transform),'none');
  assert.equal(await p.locator('.ppg').first().locator('.ppg-main-image').evaluate(i=>getComputedStyle(i).objectFit),'cover');
  await p.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
  await select(1);await p.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
  await p.evaluate(()=>{const r=document.querySelector('.ppg'),n=r.querySelector('.ppg-data'),d=JSON.parse(n.textContent);window.PortareProductGallery.destroy(r);d.slides[1].fit='cover';n.textContent=JSON.stringify(d);window.PortareProductGallery.init(r);});
  const restored=await p.locator('.ppg').first().locator('.ppg-main-image').evaluate(i=>{const s=getComputedStyle(i);return {fit:s.objectFit,position:s.objectPosition,transform:s.transform};});
  assert.equal(restored.fit,'cover');assert.equal(restored.position,'17% 81%');assert.equal(restored.transform,'matrix(1.6, 0, 0, 1.6, 0, 0)');
  console.log('PASS browser-local contain replacement, outgoing crossfade fit, return to cover, retained 17/81/160 framing restored');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

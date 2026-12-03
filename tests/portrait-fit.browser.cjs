'use strict';
// Real public staging media/markup. Preview routes only our candidate CSS/JS;
// installed mode uses the site's own files. No product/settings writes.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const mode=process.env.PPG_MODE||'baseline';
const output=process.env.PPG_OUTPUT;
if(!output)throw Error('PPG_OUTPUT is required');
const url='https://portare.up.railway.app/product/theportarechair/';
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/usr/sbin/chromium',args:['--no-sandbox']});
 const results=[];
 try {
  for(const width of [1440,390]) {
   const page=await browser.newPage({viewport:{width,height:1000}});
   const errors=[]; page.on('pageerror',e=>errors.push(e.stack));
   if(mode==='preview') {
    for(const ext of ['css','js'])await page.route('**/portare-product-gallery/assets/gallery.'+ext+'?*',r=>r.fulfill({path:path.join(__dirname,'../assets/gallery.'+ext),contentType:ext==='css'?'text/css':'application/javascript'}));
   }
   await page.goto(url+'?portrait-qa='+mode,{waitUntil:'networkidle',timeout:60000});
   await page.waitForFunction(()=>document.querySelectorAll('.ppg-initialized').length===2);
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.ppg-main-image')).every(i=>i.complete&&i.naturalWidth>0));
   const count=await page.locator('.ppg').first().locator('.ppg-thumb').count();
   for(let index=0;index<count;index++) {
    const root=page.locator('.ppg').first();
    // Keyboard selection also avoids any thumbnail-arrow overlay.
    await root.locator('.ppg-thumb').nth(index).focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(i=>document.querySelectorAll('.ppg')[0].querySelector('[data-index="'+i+'"]').getAttribute('aria-pressed')==='true',index);
    await page.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
    results.push(await measure(page,width,'chair-'+index));
   }
   results.push(await measure(page,width,'dolly',1));
   const dolly=page.locator('.ppg').nth(1);
   await dolly.locator('.ppg-stage').scrollIntoViewIfNeeded();
   await page.evaluate(()=>{const r=document.querySelectorAll('.ppg')[1].querySelector('.ppg-stage').getBoundingClientRect();scrollTo(0,scrollY+r.top-160);}); await page.waitForTimeout(200);
   await page.screenshot({path:path.join(output,'dolly-'+width+'.png')});
   fs.writeFileSync(path.join(output,'errors-'+width+'.json'),JSON.stringify(errors,null,2));
   await page.close();
  }
  if(mode==='installed') {
   const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:1000}});
   await nojs.goto(url+'?portrait-qa=nojs',{waitUntil:'networkidle'});
   assert.equal(await nojs.locator('.ppg-main-image[data-ppg-portrait="1"]').count(),2);
   assert.equal(await nojs.locator('.ppg').nth(1).locator('.ppg-main-image').evaluate(i=>getComputedStyle(i).objectFit),'contain');
   const versions=await nojs.locator('link[href*="portare-product-gallery/assets/gallery.css"]').getAttribute('href');
   assert.ok(versions.includes('ver=0.5.1'));
   await nojs.close(); console.log('PASS server-rendered portrait fit without JavaScript / 0.5.1 asset version');
  }
  fs.writeFileSync(path.join(output,'measurements.json'),JSON.stringify(results,null,2));
  assert.equal(results.length,20);
  if(mode!=='baseline') {
   const before=JSON.parse(fs.readFileSync(process.env.PPG_BASELINE+'/measurements.json','utf8'));
   assert.equal(before.length,results.length);
   for(let i=0;i<results.length;i++) {
    const a=before[i],b=results[i];
    assert.deepEqual(b.stage,a.stage,b.key+' stage unchanged');
    assert.deepEqual(b.thumbs,a.thumbs,b.key+' thumbnails unchanged');
    assert.equal(b.overflow,false);
    if(b.portrait){assert.equal(b.fit,'contain');assert.equal(b.position,'50% 50%');assert.equal(b.transform,'none');}
    else {assert.equal(b.fit,a.fit);assert.equal(b.position,a.position);assert.equal(b.transform,a.transform);}
   }
   for(const width of [1440,390])assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output,'errors-'+width+'.json'))),JSON.parse(fs.readFileSync(path.join(process.env.PPG_BASELINE,'errors-'+width+'.json'))),'browser error baseline unchanged');
  }
  console.log('PASS '+mode+': '+results.length+' real-image/viewport checks');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
async function measure(page,width,key,index=0){return page.evaluate(({width,key,index})=>{
 const root=document.querySelectorAll('.ppg')[index],img=root.querySelector('.ppg-main-image'),s=getComputedStyle(img),r=root.querySelector('.ppg-stage').getBoundingClientRect();
 return {width,key,portrait:img.naturalHeight>img.naturalWidth,fit:s.objectFit,position:s.objectPosition,transform:s.transform,stage:{width:r.width,height:r.height},thumbs:Array.from(root.querySelectorAll('.ppg-thumb')).map(b=>{const r=b.getBoundingClientRect(),s=getComputedStyle(b.querySelector('img'));return {width:r.width,height:r.height,fit:s.objectFit};}),overflow:document.documentElement.scrollWidth>innerWidth};
 },{width,key,index});}

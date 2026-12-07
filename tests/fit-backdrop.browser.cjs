'use strict';
// Real-media, read-only staging check. Preview routes candidate assets only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const mode=process.env.PPG_MODE||'installed',output=process.env.PPG_OUTPUT;
if(!output)throw Error('PPG_OUTPUT required');
const origin='https://portare.up.railway.app';
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:'/usr/sbin/chromium',args:['--no-sandbox']});
 const measurements=[];
 try{
  for(const width of [1440,390]){
   const page=await browser.newPage({viewport:{width,height:1100}});
   if(mode==='preview')for(const ext of ['css','js'])await page.route('**/portare-product-gallery/assets/gallery.'+ext+'?*',r=>r.fulfill({path:path.join(__dirname,'../assets/gallery.'+ext),contentType:ext==='css'?'text/css':'application/javascript'}));
   await page.goto(origin+'/product/theportarechair/',{waitUntil:'networkidle'});
   await page.waitForFunction(()=>document.querySelectorAll('.ppg-initialized').length===2);
   const gallery=page.locator('.ppg').nth(1),stage=gallery.locator('.ppg-stage');
   await stage.scrollIntoViewIfNeeded();
   await page.evaluate(()=>{const s=document.querySelectorAll('.ppg')[1].querySelector('.ppg-stage');scrollTo(0,scrollY+s.getBoundingClientRect().top-160);});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.ppg-main-image')).every(i=>i.complete&&i.naturalWidth>0));
   if(mode!=='baseline')await gallery.locator('.ppg-fit-backdrop').evaluate(i=>i.decode());
   const m=await gallery.evaluate(r=>{
    const i=r.querySelector('.ppg-main-image'),b=r.querySelector('.ppg-fit-backdrop'),stage=r.querySelector('.ppg-stage'),s=getComputedStyle(i),box=stage.getBoundingClientRect();
    const d={stage:[box.width,box.height],natural:[i.naturalWidth,i.naturalHeight],src:i.currentSrc,main:{filter:s.filter,fit:s.objectFit,transform:s.transform,position:s.objectPosition},background:null,radius:getComputedStyle(stage).borderRadius,clip:getComputedStyle(stage).overflow};
    if(b){const bs=getComputedStyle(b),bb=b.getBoundingClientRect();d.background={src:b.currentSrc,filter:bs.filter,fit:bs.objectFit,pointer:bs.pointerEvents,alt:b.alt,hidden:b.getAttribute('aria-hidden'),role:b.getAttribute('role'),covers:bb.left<=box.left&&bb.right>=box.right&&bb.top<=box.top&&bb.bottom>=box.bottom};}
    return d;
   });
   assert.equal(m.main.filter,'none');assert.equal(m.main.fit,'contain');assert.equal(m.main.transform,'none');
   if(mode!=='baseline'){
    await gallery.locator('.ppg-fit-backdrop').evaluate(i=>i.decode());
    assert.ok(m.background);assert.equal(m.background.src,m.src);assert.equal(m.background.filter,'blur(20px)');assert.equal(m.background.fit,'cover');assert.equal(m.background.pointer,'none');assert.equal(m.background.hidden,'true');assert.equal(m.background.alt,'');assert.equal(m.background.role,'presentation');assert.equal(m.background.covers,true);assert.equal(m.clip,'hidden');
    const first=page.locator('.ppg').first();
    const firstFit=await first.locator('.ppg-main-image').getAttribute('data-ppg-fit');
    assert.equal(await first.locator('.ppg-fit-backdrop').count(),firstFit==='contain'?1:0,'backdrop only for selected fit mode');
   }else assert.equal(m.background,null);
   measurements.push({width,...m});
   await stage.screenshot({path:path.join(output,'dolly-frame-'+width+'.png')});
   if(mode!=='baseline'){
    await gallery.locator('.ppg-fit-backdrop').evaluate(i=>i.style.visibility='hidden');
    await stage.screenshot({path:path.join(output,'dolly-sharp-only-'+width+'.png')});
    await gallery.locator('.ppg-fit-backdrop').evaluate(i=>i.style.removeProperty('visibility'));
   }
   await page.close();
  }
  if(mode==='installed'){
   for(const reduced of [false,true])for(const transition of ['fade','slide','none']){
    const page=await browser.newPage({viewport:{width:390,height:1000},reducedMotion:reduced?'reduce':'no-preference'});
    await page.goto(origin+'/product/the-portable-folding-kings-table/',{waitUntil:'networkidle'});
    await page.waitForSelector('.ppg-initialized');
    // Only browser-local test data changes. No Update/API writes.
    await page.evaluate(transition=>{const r=document.querySelector('.ppg'),n=r.querySelector('.ppg-data'),d=JSON.parse(n.textContent);window.PortareProductGallery.destroy(r);d.slides[0].fit='contain';d.slides[1].fit='contain';d.slides[2].fit='cover';n.textContent=JSON.stringify(d);r.dataset.transition=transition;r.dataset.duration='1000';window.PortareProductGallery.init(r);},transition);
    const root=page.locator('.ppg').first(),select=async i=>{await root.locator('.ppg-thumb').nth(i).focus();await page.keyboard.press('Enter');await page.waitForFunction(i=>document.querySelector('.ppg [data-index="'+i+'"]').getAttribute('aria-pressed')==='true',i);};
    await select(1);
    const pair=root.locator('.ppg-main-image').locator('..');
    assert.equal(await pair.locator('.ppg-fit-backdrop').count(),1);assert.equal(await pair.locator('.ppg-fit-backdrop').evaluate(i=>i.src),await pair.locator('.ppg-main-image').evaluate(i=>i.src));
    if(!reduced&&transition!=='none')assert.equal(await root.locator('.ppg-slide').count(),2);
    await page.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
    await select(2);await page.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
    assert.equal(await root.locator('.ppg-fit-backdrop').count(),0);
    assert.equal(await root.locator('.ppg-slide').count(),1);
    await page.evaluate(()=>{const r=document.querySelector('.ppg');window.PortareProductGallery.destroy(r);window.PortareProductGallery.init(r);window.PortareProductGallery.init(r);});
    assert.equal(await root.locator('.ppg-slide').count(),1);
    // Actual pointer click, not a forced/synthetic click: backdrop cannot block navigation.
    await root.locator('.ppg-next').click();await page.waitForFunction(()=>document.querySelector('.ppg [data-index="3"]').getAttribute('aria-pressed')==='true');
    await page.close();
   }
   const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:1000}});
   await nojs.goto(origin+'/product/theportarechair/',{waitUntil:'networkidle'});
   const bg=nojs.locator('.ppg').nth(1).locator('.ppg-fit-backdrop');assert.equal(await bg.count(),1);assert.equal(await bg.evaluate(i=>getComputedStyle(i).filter),'blur(20px)');
   assert.equal(await nojs.locator('.ppg').nth(1).locator('.ppg-main-image').evaluate(i=>getComputedStyle(i).filter),'none');await nojs.close();
  }
  fs.writeFileSync(path.join(output,'blur-measurements.json'),JSON.stringify(measurements,null,2));
  console.log('PASS '+mode+': desktop/phone sharp foreground and clipped backdrop'+(mode==='installed'?'; fade/slide/none × reduced-motion on/off, paired cleanup, pointer navigation and no-JS rendering':''));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

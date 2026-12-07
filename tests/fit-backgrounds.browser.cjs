'use strict';
// Real public markup/media with explicit browser-local settings; no server writes.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const output=process.env.PPG_OUTPUT;if(!output)throw Error('PPG_OUTPUT required');
(async()=>{
 fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:'/usr/sbin/chromium',args:['--no-sandbox']});
 try{
  for(const width of [1440,390])for(const reduced of [false,true])for(const transition of ['fade','slide','none']){
   const p=await browser.newPage({viewport:{width,height:1100},reducedMotion:reduced?'reduce':'no-preference'});
   await p.goto('https://portare.up.railway.app/product/the-portable-folding-kings-table/',{waitUntil:'networkidle'});await p.waitForSelector('.ppg-initialized');
   await p.evaluate(transition=>{const r=document.querySelector('.ppg'),n=r.querySelector('.ppg-data'),d=JSON.parse(n.textContent);window.PortareProductGallery.destroy(r);['white','black','blur'].forEach((bg,i)=>{d.slides[i].fit='contain';d.slides[i].fit_background=bg;});d.slides[3].fit='cover';d.slides[3].fit_background='black';n.textContent=JSON.stringify(d);r.dataset.duration='800';r.dataset.transition=transition;window.PortareProductGallery.init(r);},transition);
   const root=p.locator('.ppg').first(),select=async i=>{await root.locator('.ppg-thumb').nth(i).focus();await p.keyboard.press('Enter');await p.waitForFunction(i=>document.querySelector('.ppg [data-index="'+i+'"]').getAttribute('aria-pressed')==='true',i);};
   for(const [i,bg,color] of [[0,'white','rgb(255, 255, 255)'],[1,'black','rgb(0, 0, 0)'],[2,'blur','rgba(0, 0, 0, 0)'],[3,null,'rgba(0, 0, 0, 0)']]){
    if(i)await select(i);
    const m=await root.locator('.ppg-main-image').evaluate(img=>{const layer=img.closest('.ppg-slide'),s=getComputedStyle(img);return {bg:layer.getAttribute('data-ppg-background'),color:getComputedStyle(layer).backgroundColor,backdrops:layer.querySelectorAll('.ppg-fit-backdrop').length,fit:s.objectFit,filter:s.filter};});
    assert.equal(m.bg,bg);assert.equal(m.color,color);assert.equal(m.backdrops,bg==='blur'?1:0);assert.equal(m.fit,bg?'contain':'cover');assert.equal(m.filter,'none');
    await p.waitForFunction(()=>!document.querySelector('.ppg-outgoing-image'));
    assert.equal(await root.locator('.ppg-slide').count(),1);
    if(!reduced&&transition==='fade'&&bg){await root.locator('.ppg-stage').scrollIntoViewIfNeeded();await p.evaluate(()=>{const r=document.querySelector('.ppg-stage').getBoundingClientRect();scrollTo(0,scrollY+r.top-160);});await root.locator('.ppg-stage').screenshot({path:path.join(output,bg+'-'+width+'.png')});}
   }
   await p.evaluate(()=>{const r=document.querySelector('.ppg');window.PortareProductGallery.destroy(r);window.PortareProductGallery.init(r);window.PortareProductGallery.init(r);});assert.equal(await root.locator('.ppg-slide').count(),1);assert.equal(await root.locator('.ppg-fit-backdrop').count(),0);
   await root.locator('.ppg-next').click();await p.waitForFunction(()=>document.querySelector('.ppg [data-index="4"]').getAttribute('aria-pressed')==='true');await p.close();
  }
  if(process.env.PPG_RENDER_FILE){
   const rendered=JSON.parse(fs.readFileSync(process.env.PPG_RENDER_FILE,'utf8'));
   for(const [bg,html] of Object.entries(rendered)){
    const p=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:1000}});
    await p.setContent('<link rel="stylesheet" href="https://portare.up.railway.app/wp-content/plugins/portare-product-gallery/assets/gallery.css?ver=0.5.4">'+html,{waitUntil:'networkidle'});
    const main=p.locator('.ppg-main-image'),layer=main.locator('..');assert.equal(await layer.getAttribute('data-ppg-background'),bg);assert.equal(await p.locator('.ppg-fit-backdrop').count(),bg==='blur'?1:0);
    if(bg!=='blur')assert.equal(await layer.evaluate(e=>getComputedStyle(e).backgroundColor),bg==='white'?'rgb(255, 255, 255)':'rgb(0, 0, 0)');
    assert.equal(await main.evaluate(e=>getComputedStyle(e).filter),'none');await p.close();
   }
   console.log('PASS actual deployed PHP-rendered markup for blur/white/black without JavaScript (in-memory metadata overrides only)');
  }
  console.log('PASS both widths × three transition modes × reduced motion on/off: white/black/blur/crop switching, cleanup, unblurred foreground and pointer navigation');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

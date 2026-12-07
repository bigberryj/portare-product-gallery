'use strict';
// Read-only verification using real public staging images and shipped assets.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const mode=process.env.PPG_MODE||'installed',output=process.env.PPG_OUTPUT;
if(!output)throw Error('PPG_OUTPUT required');
const origin='https://portare.up.railway.app';
const pages=[['/product/the-portable-folding-kings-table/#diningsquare',4],['/product/theportarechair/',2]];
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({executablePath:'/usr/sbin/chromium',headless:true,args:['--no-sandbox']});
 const rows=[],errors={},expected={};
 try{
  for(const width of [1440,390])for(const [route,roots] of pages){
   const page=await browser.newPage({viewport:{width,height:1000}});
   const key=width+'-'+(route.includes('kings')?'tables':'chairs');errors[key]=[];
   page.on('pageerror',e=>errors[key].push(e.stack));
   if(mode==='legacy')for(const ext of ['css','js']){
    const body=execFileSync('git',['show','2690f52:assets/gallery.'+ext],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
    await page.route('**/portare-product-gallery/assets/gallery.'+ext+'?*',r=>r.fulfill({body,contentType:ext==='css'?'text/css':'application/javascript'}));
   }
   await page.goto(origin+route,{waitUntil:'networkidle',timeout:60000});
   await page.waitForFunction(n=>document.querySelectorAll('.ppg-initialized').length===n,roots);
   for(let g=0;g<roots;g++){
    const root=page.locator('.ppg').nth(g),id=await root.getAttribute('data-product-id');
    const count=await root.locator('.ppg-thumb').count();expected[width+'-'+id]=count;
    for(let i=0;i<count;i++){
     await root.locator('.ppg-thumb').nth(i).focus();await page.keyboard.press('Enter');
     await page.waitForFunction(({g,i})=>{const r=document.querySelectorAll('.ppg')[g];return r.querySelector('[data-index="'+i+'"]').getAttribute('aria-pressed')==='true'&&!r.querySelector('.ppg-outgoing-image');},{g,i},{timeout:25000});
     await page.waitForFunction(g=>{const i=document.querySelectorAll('.ppg')[g].querySelector('.ppg-main-image');return i.complete&&i.naturalWidth>0;},g);
     const result=await page.evaluate(({g,i,width})=>{
      const r=document.querySelectorAll('.ppg')[g],img=r.querySelector('.ppg-main-image'),s=getComputedStyle(img),b=r.querySelector('.ppg-stage').getBoundingClientRect();
      const slide=JSON.parse(r.querySelector('.ppg-data').textContent).slides[i];
      return {key:width+'-'+r.dataset.productId+'-'+i,id:r.dataset.productId,image:slide.id,configuredFit:slide.fit,width,fit:s.objectFit,position:s.objectPosition,transform:s.transform,stage:[b.width,b.height],thumbs:Array.from(r.querySelectorAll('.ppg-thumb')).map(t=>{const b=t.getBoundingClientRect();return [b.width,b.height,getComputedStyle(t.querySelector('img')).objectFit];}),overflow:document.documentElement.scrollWidth>innerWidth};
     },{g,i,width});
     if(mode==='installed')assert.equal(result.fit,result.configuredFit==='contain'?'contain':'cover',result.key);
     assert.equal(result.overflow,false,result.key+' no overflow');rows.push(result);
     fs.writeFileSync(path.join(output,'measurements.json'),JSON.stringify(rows,null,2));
    }
    if(id==='15600'||id==='8987'){
     // First table image is the reported portrait regression.
     await root.locator('.ppg-thumb').first().focus();await page.keyboard.press('Enter');
     await page.waitForFunction(g=>{const r=document.querySelectorAll('.ppg')[g];return r.querySelector('[data-index="0"]').getAttribute('aria-pressed')==='true'&&!r.querySelector('.ppg-outgoing-image');},g);
     await page.evaluate(g=>{const r=document.querySelectorAll('.ppg')[g].querySelector('.ppg-stage').getBoundingClientRect();scrollTo(0,scrollY+r.top-160);},g);
     await page.waitForTimeout(250);await page.screenshot({path:path.join(output,id+'-'+width+'.png')});
    }
   }
   fs.writeFileSync(path.join(output,'errors.json'),JSON.stringify(errors,null,2));await page.close();
  }
  assert.equal(rows.length,Object.values(expected).reduce((n,v)=>n+v,0));
  assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
  fs.writeFileSync(path.join(output,'expected.json'),JSON.stringify(expected,null,2));
  if(mode==='installed'){
   const before=JSON.parse(fs.readFileSync(path.join(process.env.PPG_BASELINE,'measurements.json')));
   assert.equal(rows.length,before.length);
   const byKey=new Map(before.map(r=>[r.key,r]));
   for(const row of rows){const prior=byKey.get(row.key);assert.ok(prior);assert.deepEqual(row.stage,prior.stage,row.key+' stage');assert.deepEqual(row.thumbs,prior.thumbs,row.key+' thumbs');
    if(row.id!=='15600'||process.env.PPG_COMPARE==='current'){for(const k of ['fit','position','transform'])assert.equal(row[k],prior[k],row.key+' original '+k);}
    else {assert.equal(row.fit,'contain');assert.equal(row.position,'50% 50%');assert.equal(row.transform,'none');}
   }
   assert.deepEqual(errors,JSON.parse(fs.readFileSync(path.join(process.env.PPG_BASELINE,'errors.json'))),'exact error baseline');
   const nojs=await browser.newPage({javaScriptEnabled:false});
   await nojs.goto(origin+'/product/theportarechair/',{waitUntil:'networkidle'});
   const configured=await nojs.locator('.ppg-data').evaluateAll(nodes=>nodes.filter(n=>JSON.parse(n.textContent).slides[0]?.fit==='contain').length);
   assert.equal(await nojs.locator('.ppg-main-image[data-ppg-fit="contain"]').count(),configured);
   assert.equal(await nojs.locator('.ppg').nth(1).locator('.ppg-main-image').evaluate(i=>getComputedStyle(i).objectFit),'contain');await nojs.close();
  }
  console.log('PASS '+mode+': '+rows.length+' real slide/viewport cases, '+Object.keys(expected).length+' gallery/viewport groups');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
const {once}=require('node:events');

(async()=>{
 const server=spawn('python3',['-u','-m','http.server','0','--bind','127.0.0.1','--directory','web'],{stdio:['ignore','pipe','inherit']});
 let browser;
 try {
  const [banner]=await once(server.stdout,'data');
  const origin='http://127.0.0.1:'+String(banner).match(/port (\d+)/)[1];
  browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin||url.protocol==='data:')return route.continue();
   errors.push('Unexpected external request');
   return route.abort();
  });
  await page.addInitScript(()=>{
   window.calls=[];
   window.WebSocket=class {constructor(){window.calls.push('WebSocket');throw Error('Offline test')}};
   Object.defineProperty(navigator,'mediaDevices',{value:{
    getUserMedia(){window.calls.push('microphone/camera');throw Error('Offline test')},
    getDisplayMedia(){window.calls.push('screen');throw Error('Offline test')}
   }});
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testCopy=text}}});
  });
  const el=id=>page.locator('#'+id);
  async function download(id){
   const dl=page.waitForEvent('download');
   await el(id).click();
   return fs.readFileSync(await (await dl).path(),'utf8');
  }
  async function responsive(state){
   for(const width of [320,360,390,420,580,768,831,1024,1280]){
    await page.setViewportSize({width,height:844});
    assert.ok(await el('modeTag').isVisible());
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=1,state+' overflow '+width+' by '+overflow);
    if(width===390&&state!=='setup'){
     await page.evaluate(()=>window.scrollTo(0,0));
     if(state==='sample')await el('studio').evaluate(e=>e.scrollIntoView());
     await page.screenshot({path:state==='home'?'mobile-preview.png':'sample-mobile-preview.png'});
    }
   }
   await page.setViewportSize({width:1440,height:960});
  }
  await page.goto(origin);
  await el('capture').waitFor();
  assert.match(await el('status').textContent(),/Ready/);
  assert.ok(await el('setup').isHidden());
  await page.screenshot({path:'desktop-preview.png'});
  await responsive('home');
  await el('archiveControls').waitFor({state:'visible'});
  assert.match(await el('archiveStatus').textContent(),/Archived session loaded/);
  assert.match(await el('archiveFrame').getAttribute('src'),/before.jpg$/);
  await el('archiveNext').click();
  assert.match(await el('archiveFrame').getAttribute('src'),/after.jpg$/);
  await el('archiveNext').click();
  assert.ok(await el('archivePrompt').isVisible());
  await el('archiveNext').click();
  assert.match(await el('archiveSeverity').textContent(),/medium/);
  await el('archiveNext').click();
  await el('archiveNext').click();
  assert.match(await el('archiveSeverity').textContent(),/low.*unit: 5/);
  assert.ok(await el('archiveNext').isDisabled());
  await el('archivePrev').click();
  assert.ok(await el('archiveDraft').isHidden());
  await el('archiveSteps').getByRole('button',{name:'6 · Draft 2'}).click();
  await el('archive').screenshot({path:'archive-preview.png'});
  await page.setViewportSize({width:390,height:844});
  await el('archive').screenshot({path:'archive-mobile-preview.png'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.setViewportSize({width:1440,height:960});

  await page.click('#replay');
  await page.click('#fixtureAction');
  const frame=()=>el('capture').evaluate(c=>c.toDataURL('image/jpeg',.83).split(',')[1]);
  const after=await frame();
  await page.click('#fixtureReset');
  const before=await frame();
  assert.notEqual(before,after);
  fs.mkdirSync('fixtures',{recursive:true});
  for(const [name,b64] of Object.entries({before,after})){
   fs.writeFileSync('fixtures/'+name+'.b64',b64);
   fs.writeFileSync('fixtures/'+name+'.jpg',Buffer.from(b64,'base64'));
  }
  await page.click('#canvasAction');
  assert.match(await el('counts').textContent(),/Delivered: 2 · Clicks: 1/);
  await page.click('.hero [data-setup]');
  await page.selectOption('#source','camera');
  assert.ok(await el('placeholder').isVisible());
  await responsive('setup');
  await el('key').fill('dummy');
  page.once('dialog',dialog=>dialog.dismiss());
  await page.click('#start');
  assert.match(await el('status').textContent(),/Ready/);
  await page.click('#sample');
  assert.equal(await el('key').inputValue(),'');
  assert.match(await el('sourceTag').textContent(),/^SANDBOX/);
  assert.equal(await el('modeTag').textContent(),'SAMPLE · NOT MODEL');
  assert.equal(await el('title').inputValue(),'Delivery count increments twice on one click');
  assert.match(await el('transcript').textContent(),/No model call occurred/);
  assert.ok(await el('reader').isVisible());
  assert.ok(!await el('includeEvidence').isChecked());
  await page.waitForFunction(()=>document.getAnimations().every(a=>a.playState==='finished'));
  await page.screenshot({path:'sample-preview.png'});
  await el('receipt').screenshot({path:'receipt-preview.png'});
  await responsive('sample');
  await el('beforeClick').click();
  assert.match(await el('compareCounts').textContent(),/Delivered: 0 · Clicks: 0/);
  await el('afterClick').click();
  assert.match(await el('compareCounts').textContent(),/Delivered: 2 · Clicks: 1/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await el('replay').click();
  assert.equal(await el('result').textContent(),'0');
  await el('replay').click();
  assert.equal(await el('result').textContent(),'2');
  const original=JSON.parse(await download('download'));
  assert.equal(original.evidence_jpeg_base64,null);
  assert.equal(original.source,'simulated_sample');
  assert.equal(original.model,null);
  assert.match(original.report,/SIMULATED SAMPLE/);
  await page.click('#edit');
  await el('title').fill('Manual correction: one click counts twice');
  await el('level').selectOption('low');
  await page.click('#read');
  assert.match(await el('heading').textContent(),/Manual correction/);
  await page.click('#evidenceBox summary');
  assert.ok(await el('evidenceImage').isVisible());
  await page.check('#includeEvidence');
  const saved=JSON.parse(await download('download'));
  assert.match(saved.report,/Manual correction/);
  assert.equal(saved.draft.severity,'low');
  assert.match(saved.evidence_jpeg_base64,/^\/9j\//);
  await page.click('#copy');
  assert.equal(await page.evaluate(()=>window.testCopy),saved.report);
  assert.equal(await download('saveMarkdown'),saved.report);
  await page.uncheck('#includeEvidence');
  const textOnly=JSON.parse(await download('download'));
  assert.equal(textOnly.evidence_jpeg_base64,null);
  assert.equal(textOnly.report,saved.report);
  page.once('dialog',dialog=>dialog.dismiss());
  await page.click('#sample');
  assert.match(await el('title').inputValue(),/Manual correction/);
  await page.click('.hero [data-setup]');
  assert.ok(await el('setup').isVisible());
  assert.ok(await el('comparison').isHidden());
  assert.match(await el('heading').textContent(),/Manual correction/);
  assert.deepEqual(await page.evaluate(()=>window.calls),[]);
  assert.deepEqual(errors,[]);
  console.log('Passed: sandbox delta/reset, cancelled live consent, simulated sample, preview/edit, severity, copy and .md parity, JSON provenance and screenshot opt-in, draft retention, 9 widths × 3 states, no media calls, WebSockets, external requests or uncaught errors.');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})

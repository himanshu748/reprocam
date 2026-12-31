const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {spawn}=require('node:child_process');
(async()=>{const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory','web'],{stdio:'ignore'});let b;try{
await new Promise(r=>setTimeout(r,500));b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});const page=await b.newPage({viewport:{width:1440,height:1000}});let errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/');await page.locator('#capture').waitFor();
await page.screenshot({path:'desktop-preview.png',fullPage:true});assert.match(await page.locator('#status').textContent(),/Ready/);
await page.click('#fixtureAction');const j1=await page.locator('#capture').evaluate(c=>c.toDataURL('image/jpeg',.83));await page.click('#fixtureReset');
const j0=await page.locator('#capture').evaluate(c=>c.toDataURL('image/jpeg',.83));assert.notEqual(j0,j1);fs.mkdirSync('fixtures',{recursive:true});fs.writeFileSync('fixtures/before.b64',j0.split(',')[1]);fs.writeFileSync('fixtures/after.b64',j1.split(',')[1]);fs.writeFileSync('fixtures/before.jpg',Buffer.from(j0.split(',')[1],'base64'));fs.writeFileSync('fixtures/after.jpg',Buffer.from(j1.split(',')[1],'base64'));
await page.click('#canvasAction');
assert.match(await page.locator('#counts').textContent(),/Delivered: 2 · Clicks: 1/);
await page.selectOption('#source','camera');
assert.ok(await page.locator('#placeholder').isVisible());
await page.click('#sample');
assert.match(await page.locator('#sourceTag').textContent(),/^SANDBOX/);
assert.equal(await page.locator('#modeTag').textContent(),'SAMPLE · NOT MODEL');assert.equal(await page.locator('#title').inputValue(),'Delivery count increments twice on one click');assert.match(await page.locator('#transcript').textContent(),/No model call occurred/);assert.ok(await page.locator('#evidenceImage').isVisible());await page.screenshot({path:'sample-preview.png',fullPage:true});
await page.locator('#title').fill('Manual correction: one click counts twice');const dl=page.waitForEvent('download');await page.click('#download');const file=await (await dl).path();const exportData=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(exportData.source,'simulated_sample');assert.equal(exportData.model,null);assert.match(exportData.report,/SIMULATED SAMPLE/);assert.match(exportData.report,/Manual correction/);assert.ok(exportData.evidence_jpeg_base64);
// Exercise copy without changing the host clipboard.
await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testCopy=text}}}));
await page.click('#copy');
assert.equal(await page.evaluate(()=>window.testCopy),exportData.report);
await page.uncheck('#includeEvidence');
const textDownload=page.waitForEvent('download');
await page.click('#download');
const textOnly=JSON.parse(fs.readFileSync(await (await textDownload).path(),'utf8'));
assert.equal(textOnly.evidence_jpeg_base64,null);
assert.equal(textOnly.report,exportData.report);
page.once('dialog',dialog=>dialog.dismiss());
await page.click('#sample');
assert.match(await page.locator('#title').inputValue(),/Manual correction/);
for(const width of [320,390,768,1024]){await page.setViewportSize({width,height:844});assert.ok(await page.locator('#modeTag').isVisible());const widths=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);assert.ok(widths[0]<=widths[1]+1,'overflow '+width);if(width===390)await page.screenshot({path:'mobile-preview.png',fullPage:true})}
assert.deepEqual(errors,[]);console.log('Browser checks passed: initial state, fixture delta/reset, clearly labeled local sample, editable report, download provenance, screenshot evidence, mobile/tablet/desktop no overflow, no uncaught browser errors.');
}finally{await b?.close();server.kill()}})().catch(e=>{console.error(e.message);process.exitCode=1})

// Default: isolated offline UI test. Only --live + explicit credit confirmation
// can enable one real browser connection. Never relay page logs or exceptions.
'use strict';
const live=process.argv.includes('--live');
const key=live?process.env.MODELBEST_API_KEY?.trim():'offline-fake-session-key';
delete process.env.MODELBEST_API_KEY;
delete process.env.DEBUG;
delete process.env.PWDEBUG;
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {once}=require('node:events');
const {setTimeout:pause}=require('node:timers/promises');
const wall=setTimeout(()=>{console.error('Browser verification deadline reached');process.exit(1)},75000);
let phase='configuration';
const fail=()=>{throw Error('Check failed')};
const check=x=>{if(!x)fail()};
const clean=x=>{if(Buffer.from(x).includes(key))fail()};
const frames=[];
const pair=process.argv.includes('--pair');
const reference=pair&&process.argv.includes('--reference');
const output=live?'browser-evidence':'mock-browser-evidence';
const endpoint='wss://api.modelbest.ai/v1/realtime?model=MiniCPM-o-5.5&mode=omni&ref_audio_lang=en';
function mockTransport(expected){
 const test=window.mock={units:0,events:0,results:0,problems:[],calls:0};
 const check=x=>{if(!x)test.problems.push('mismatch')};
 window.WebSocket=class{
  static OPEN=1;
  readyState=1;bufferedAmount=0;messages=[];tools=[];
  constructor(url,protocols){
   test.calls++;
   check(url===expected&&protocols.join(',')==='map.realtime,map-api-key.offline-fake-session-key');
   check(!document.querySelector('#key').value);
   setTimeout(()=>{
    if(window.failConnection){this.onerror();return}
    this.onopen();
   },10);
  }
  emit(type,props={}){this.onmessage({data:JSON.stringify({type,...props})})}
  send(raw){
   const e=JSON.parse(raw);
   switch(e.type){
    case 'session.init':
     check(e.payload.fc_duplex===true);
     this.emit('session.queued');
     setTimeout(()=>{
      this.emit('session.created',{session_id:'mock-session-identifier',session_config:{model:'MiniCPM-o-5.5',mode:'omni',fc_duplex:true,generate_audio:true}});
      this.emit('session.created');
     },20);break;
    case 'input.append':{
     const i=test.units++;
     check(atob(e.input.audio_base64)==='\0'.repeat(64000));
     check(e.input.video_frames.length===1&&e.input.video_frames[0].startsWith('/9j/'));
     if(!i)this.first=e.input.video_frames[0];
     const messages=this.messages.splice(0),tools=this.tools.splice(0);
     if(messages.length)check(this.first!==e.input.video_frames[0]);
     setTimeout(()=>{
      this.emit('response.unit.started',{unit_index:i,standalone_events:messages,tool_events:tools});
      if(messages.length){
       const correction=test.events===2;
       const ev={tool_call_id:'tc_'+test.events,call:{name:'draft_issue',arguments:{
        title:'Offline test draft',observed:'Simulated observation',expected:'Simulated expectation',steps:['Compare views'],severity:correction?'low':'medium',evidence_unit:correction?i:0
       }}};
       this.emit('response.tool_call.done',{...ev,error:'bad',tool_call_id:'parse'});
       this.emit('response.tool_call.done',ev);this.emit('response.tool_call.done',ev);
       this.emit('response.spoken.delta',{steps:[{kind:'text',text:'Partial'}]});
       this.emit('response.spoken.end',{reason:'turn_eos',full_text:'Simulated reply.'});
      }
      this.emit('response.unit.committed',{unit_index:i});this.emit('response.unit.committed',{unit_index:i});
     },25);break;
    }
    case 'input.standalone_event':
     test.events++;check(e.event_id==='operator_'+test.events);
     this.messages.push({event_id:e.event_id});break;
    case 'input.tool_result':
     test.results++;check(e.tool_call_id==='tc_'+test.results&&JSON.parse(e.content).status==='draft_saved_locally');
     this.tools.push({type:'tool_result',tool_call_id:e.tool_call_id});break;
    case 'session.close':test.closed=true;break;
    default:check(false);
   }
  }
  close(){this.readyState=3}
 };
}
async function main(){
 check(key&&(!live||process.env.REPROCAM_FREE_CREDIT_CONFIRMED==='true'));
 if(live)check(!fs.existsSync(output));
 const opts=process.argv.slice(2).filter(x=>x!=='--live'&&x!=='--reference');
 check(pair?opts.length===4&&opts[0]==='--pair':!opts.length);
 const request=pair?fs.readFileSync(opts[3],'utf8').trim():'I clicked Mark delivered once. Draft an issue using the visible counts before and after. Expected one delivery per click.';
 check(request&&request.length<=420);
 const questions=[
  request+' Set severity to medium. '+(reference?'Use observed frame 1 for evidence.':'Use the latest after frame for evidence.'),
  reference?'Correction: set severity low for the synthetic local fixture. Keep the observation and steps. Revise the draft.':'Correction: change severity to low. Keep the observed behavior and steps. Please call draft_issue again with the updated report and latest after frame.'
 ];
 for(const q of questions)clean(q);
 const {chromium}=require('playwright');
 const allowed={'/':'text/html','/app.js':'text/javascript','/fixture.js':'text/javascript','/protocol.js':'text/javascript','/style.css':'text/css','/receipt/before.jpg':'image/jpeg','/receipt/after.jpg':'image/jpeg'};
 const server=http.createServer((req,res)=>{
  if(!Object.hasOwn(allowed,req.url)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':allowed[req.url],'Cache-Control':'no-store',
   'Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; connect-src "+(live?'wss://api.modelbest.ai':"'none'"),
   'Permissions-Policy':'camera=(), microphone=(), display-capture=()'});
  res.end(fs.readFileSync(req.url==='/'?'web/index.html':'web'+req.url));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  phase='browser launch';
  browser=await chromium.launch({headless:true,...(!live&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--disable-background-networking']});
  const page=await browser.newPage({viewport:{width:1440,height:1230},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
  page.setDefaultTimeout(4500);
  let problem=false,confirmed=false;
  page.on('pageerror',()=>{problem=true});
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(({live,endpoint})=>{
   window.mediaRequests=0;
   const reject=()=>{window.mediaRequests++;throw Error('No devices allowed')};
   Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:reject,getDisplayMedia:reject}});
   if(live){
    const Native=window.WebSocket;
    let opened=false;
    window.WebSocket=class extends Native{
     constructor(url,protocols){
      if(opened||url!==endpoint)throw Error('Unexpected connection');
      opened=true;super(url,protocols);
     }
    };
   }
  },{live,endpoint});
  if(!live)await page.addInitScript(mockTransport,endpoint);
  const el=id=>page.locator('#'+id);
  const stats=()=>el('proof').evaluate(e=>JSON.parse(e.dataset.stats));
  const safePage=async()=>{
   check(await page.evaluate(secret=>{
    return !document.querySelector('#key').value&&!document.body.textContent.includes(secret)&&
      !Array.from(document.querySelectorAll('input,textarea,select')).some(e=>e.value.includes(secret))&&window.mediaRequests===0;
   },key));
  };
  async function capture(){
   check(confirmed);
   await safePage();
   await el('studio').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
   const jpeg=await page.screenshot({type:'jpeg',quality:90,timeout:3000});
   await safePage();clean(jpeg);
   frames.push({jpeg,at:new Date().toISOString()});
  }
  async function setup(){
   await page.goto(origin);
   await page.click('.hero [data-setup]');
   await el('inputMode').selectOption('typed');
   await el('source').selectOption(pair?'pair':'fixture');
   if(pair){
    if(reference)await el('reference').check();
    for(const [idx,id] of [[1,'beforeFile'],[2,'afterFile']]){
     const data=fs.readFileSync(opts[idx]);clean(data);
     check(data.length<10000000);
     const png=data[0]===137;
     await el(id).setInputFiles({name:png?'screen.png':'screen.jpg',mimeType:png?'image/png':'image/jpeg',buffer:data});
    }
    await page.waitForFunction(()=>!document.querySelector('#start').disabled);
    await el('showBefore').click();
   }
   check(await el('key').getAttribute('type')==='password');
   if(!live){
    await page.setViewportSize({width:390,height:844});
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.setViewportSize({width:1440,height:1230});
   }
   await el('key').fill(key);
  }
  async function begin(accept){
   page.once('dialog',async d=>{
    if(accept&&d.type()==='confirm'&&d.message().includes('I have free credit')&&d.message().includes('no microphone')){
     confirmed=true;await d.accept();
    }else await d.dismiss();
   });
   await el('start').click();
  }
  phase='local setup';
  await setup();
  if(!live){
   await begin(false);
   check(await page.evaluate(()=>!window.mock.calls&&!window.mediaRequests));
   await page.evaluate(()=>{window.failConnection=true});
   await begin(true);
   await page.waitForFunction(()=>document.querySelector('#modeTag').textContent==='NOT CONNECTED');
   await safePage();
   check((await el('status').textContent()).includes('connection failed'));
   confirmed=false;await setup();
   await el('studio').evaluate(e=>{
    const mark=document.createElement('strong');mark.textContent='OFFLINE MOCK · NO MODEL CALL';e.prepend(mark);
   });
  }
  phase='consent';
  await begin(true);check(confirmed);await safePage();
  phase='waiting for session.created';
  await page.waitForFunction(()=>{
   const p=JSON.parse(document.querySelector('#proof').dataset.stats);return p.sent||p.endedAt;
  },null,{timeout:36500});
  let p=await stats(),changed=false,submitted=0,next=0;
  const started=Date.now();
  phase='session';
  while(!p.endedAt&&Date.now()-started<(live?32000:12000)){
   if(Date.now()>=next){await capture();next=Date.now()+(live?500:1000)}
   if(!changed&&p.sent>=(live?5:2)){
    await el(pair?'showAfter':'fixtureAction').click();changed=true;await capture();
   }
   if(changed&&((submitted===0&&p.events.some(e=>e.type==='input.append'&&e.frame===(reference?'expected':'after')))||
      (submitted===1&&((p.revisions>=1&&p.sent>=(live?16:5))||p.sent>=23)))){
    const message=el('message'),q=questions[submitted];
    await message.focus();
    for(const fraction of [.5,1]){
     const part=q.slice(Math.floor(q.length*(fraction-.5)),Math.floor(q.length*fraction));
     await page.keyboard.insertText(part);await capture();
    }
    check(await message.inputValue()===q);
    await el('sendMessage').click();submitted++;
    check(await message.inputValue()==='');
   }
   await pause(120);p=await stats();
  }
  phase='shutdown';
  await capture();
  if(!(await stats()).endedAt)await el('stop').click();
  p=await stats();
  const changes=p.events.filter(e=>e.type==='draft_issue');
  const correction=p.events.find(e=>e.type==='operator_received'&&e.total===2);
  const medium=changes.some(e=>e.severity==='medium'&&e.at<correction?.at);
  const corrected=!!correction&&medium&&changes.at(-1)?.severity==='low'&&changes.at(-1).at>=correction.at;
  const acknowledgedDrafts=new Set(p.events.filter(e=>e.type==='tool_result_received'&&Number.isInteger(e.revision)).map(e=>e.revision));
  const completed=acknowledgedDrafts.size>=2&&acknowledgedDrafts.has(p.revisions)&&!problem&&['Stopped · review locally','35-second limit reached · review locally'].includes(p.stopReason)&&p.sent>=(live?28:6)&&p.sent<=35&&p.committed>0&&p.acknowledged===2&&p.resultsAck>=2&&corrected;
  if(!live){
   const m=await page.evaluate(()=>window.mock);
   check(!m.problems.length&&m.closed&&m.calls===1&&m.results===2&&m.events===2&&m.units===p.committed);
   check((await el('transcript').textContent()).trim()==='Simulated reply.\nSimulated reply.');
   const units=p.events.filter(e=>e.type==='input.append');
   check(units.every((e,i)=>e.unit===i&&(!i||Date.parse(e.at)-Date.parse(units[i-1].at)>=950)));
   check(p.revisions===2&&p.sessionHash?.length===12&&p.evidenceState===(reference?'expected':'after')&&changes[0].frame===(reference?'observed':'before'));
  }
  phase='sanitized evidence';
  const receipt={reference,acknowledgedDrafts:[...acknowledgedDrafts],kind:live?'ModelBest browser session attempt':'OFFLINE MOCK ONLY',method:pair?'Controlled captured-screen replay':'Parcelboard sandbox',microphone:false,completed,corrected,...p,
   audioChunks:Number(await el('audioCount').textContent()),frames:frames.map(({at},i)=>({file:'frame-'+String(i).padStart(3,'0')+'.jpg',at}))};
  const json=JSON.stringify(receipt,null,2);
  clean(json);
  if(!live)check(!json.includes('mock-session-identifier'));
  const dir=live?output:fs.mkdtempSync(output+'-');
  if(live)fs.mkdirSync(dir,{mode:0o700});
  for(const [i,{jpeg}] of frames.entries())fs.writeFileSync(path.join(dir,receipt.frames[i].file),jpeg);
  fs.writeFileSync(path.join(dir,'receipt.json'),json);
  console.log(JSON.stringify({live,pair,completed,connected:!!p.createdAt,sent:p.sent,committed:p.committed,revisions:p.revisions,acknowledged:p.acknowledged,resultsAck:p.resultsAck,corrected,frames:frames.length}));
  if(!completed)process.exitCode=1;
 }finally{await browser?.close();server.close()}
}
main().catch(()=>{console.error('Browser check stopped during '+phase);process.exitCode=1}).finally(()=>clearTimeout(wall));

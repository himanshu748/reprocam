import {MODEL,ENDPOINT,CAP_SECONDS,initMessage,inputMessage,resample,decodePcm,DraftLedger,markdown} from './protocol.js';
import {ParcelFixture,drawFixture} from './fixture.js';
const $=id=>document.getElementById(id);
const fixture=new ParcelFixture(),canvas=$('capture'),video=$('preview');
let state=null,ledger=new DraftLedger(),frames=new Map(),sampleMode=false,logs=[];
function setText(id,s){$(id).textContent=s}
function setStatus(s){setText('status',s)}
function log(s){logs.push(s);logs=logs.slice(-12);$('timeline').replaceChildren(...logs.map(t=>{const el=document.createElement('span');el.textContent=t;return el}));$('timeline').scrollTop=$('timeline').scrollHeight}
const images={before:null,after:null};
let selected='before',proof=null,reviewerUnit=null;
// Only validated proposals. The browser proof runner reads this after stop.
export function modelDrafts(){return structuredClone(ledger.revisions)}
function positionEvidence(review){
 $('studio').classList.toggle('reviewing',review);
 if(review)$('livePanel').prepend($('evidenceBox'));
 else $('projectLabel').before($('evidenceBox'));
}
function displayEvidence(){
 const model=ledger.current.evidence_unit,unit=reviewerUnit??model;
 $('evidenceImage').src='data:image/jpeg;base64,'+frames.get(unit);
 $('evidenceChoice').value=String(unit);
 $('useModel').disabled=reviewerUnit===null;
 setText('choiceLabel',(reviewerUnit===null?'Model':'Reviewer')+' selected unit '+unit);
 setText('evidenceNote','Model proposed unit '+model+'. Review for private data before including the screenshot.');
 $('includeEvidence').checked=false;updateExportHint();
}
function reviewFrames(s){
 positionEvidence(true);
 $('evidenceBox').open=true;
 $('frameControls').hidden=false;
 $('evidenceChoice').replaceChildren(...Array.from(s.labels,([unit,label])=>
  new Option('Unit '+unit+' · '+label+(unit===ledger.current.evidence_unit?' · Model choice':''),String(unit))));
 displayEvidence();
 setText('origin','Session ended. Review the text and screenshot before sharing.');
 if(!s.complete&&!s.partial)setText('transcript','No spoken text returned. Drafts arrived through tool calls.');
}
$('evidenceChoice').addEventListener('change',()=>{
 const unit=Number($('evidenceChoice').value);
 if(state||!frames.has(unit)||!ledger.current)return;
 reviewerUnit=unit===ledger.current.evidence_unit?null:unit;
 displayEvidence();
});
$('useModel').addEventListener('click',()=>{reviewerUnit=null;displayEvidence()});
const isPair=()=>$('source').value==='pair';
async function chooseImage(side){
 const input=$(side+'File'),file=input.files[0];
 images[side]?.close();images[side]=null;
 selected=side;updateControls();
 if(!file)return;
 try{
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>10000000)throw Error();
  const bmp=await createImageBitmap(file);
  if(input.files[0]!==file){bmp.close();return}
  if(bmp.width*bmp.height>24000000){bmp.close();throw Error()}
  images[side]=bmp;updateControls();
 }catch{input.value='';setText('selection','Choose a JPEG or PNG under 10 MB and 24 megapixels.')}
}
const reference=()=>isPair()&&$('reference').checked;
const frameLabel=()=>reference()?(selected==='before'?'observed':'expected'):selected;
function renderPair(){
 const first=reference()?'Observed':'Before',second=reference()?'Expected':'After';
 setText('firstLabel',first+' · JPEG or PNG');
 setText('secondLabel',second+' · JPEG or PNG');
 setText('showBefore','Show '+first.toLowerCase());
 setText('showAfter','Show '+second.toLowerCase());
 const bmp=images[selected],c=canvas.getContext('2d');
 canvas.hidden=false;$('placeholder').hidden=true;
 c.fillStyle='#242122';c.fillRect(0,0,640,360);
 if(bmp){
  const scale=Math.min(640/bmp.width,360/bmp.height),w=bmp.width*scale,h=bmp.height*scale;
  c.drawImage(bmp,(640-w)/2,(360-h)/2,w,h);
 }
 setText('sourceTag','REPLAY / '+frameLabel().toUpperCase());
 canvas.setAttribute('aria-label','Captured-screen replay · '+selected);
 setText('selection',bmp?'Showing '+frameLabel()+' · '+(state?.ready?'sent on the next unit':'local preview'):'Select both screenshots above.');
 for(const side of ['before','after']){
  const button=$(side==='before'?'showBefore':'showAfter');
  button.disabled=!images[side];button.setAttribute('aria-pressed',String(side===selected));
 }
}
function renderProof(){
 const p=proof;
 $('proof').hidden=!p;
 if(!p){delete $('proof').dataset.stats;return}
 $('proof').dataset.stats=JSON.stringify(p);
 setText('connection',(p.endedAt?(p.createdAt?'Ended':'Not connected'):p.createdAt?'Connected to ModelBest':'Connecting to ModelBest')+(p.sessionHash?' · Session hash '+p.sessionHash:''));
 setText('modelProof','Requested '+MODEL+' · omni · FC duplex');
 const config=[p.reportedModel,p.mode,p.fc===null?null:p.fc?'FC on':'FC off',typeof p.generateAudio==='boolean'?(p.generateAudio?'Audio on':'Audio off'):null].filter(Boolean);
 setText('configProof',config.length?'Provider reported '+config.join(' · '):'Provider did not report model or configuration.');
 setText('receipts',p.committed+'/'+p.sent+' committed · '+p.acknowledged+'/'+p.messages+' messages received · '+'Draft revisions '+p.revisions+' · '+p.resultsAck+'/'+p.results+' tool results received');
 setText('frameProof',p.evidence===null?'':'Severity '+p.severity+' · Model selected unit '+p.evidence+' · '+p.evidenceState+(p.evidenceState==='before'?' · Check this earlier frame before sharing.':p.evidenceState==='expected'?' · This reference does not show the defect.':''));
}
function recordEvent(type,fields={}){
 if(proof.events.length<250)proof.events.push({at:new Date().toISOString(),type,...fields});
 renderProof();
}
async function fingerprint(id,p){
 if(typeof id!=='string'||id.length<8||!crypto.subtle)return;
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)));
 if(p===proof){p.sessionHash=Array.from(bytes.slice(0,6),x=>x.toString(16).padStart(2,'0')).join('');renderProof()}
}
function draw(){
 const source=$('source').value,isFixture=source==='fixture';
 setText('sourceTag',(isFixture?'SANDBOX':source.toUpperCase())+' / 640 × 360');
 const comparing=sampleMode&&$('setup').hidden;
 $('fixtureControls').hidden=!isFixture||comparing;
 $('canvasAction').hidden=!isFixture||comparing;
 $('placeholder').hidden=isFixture||!video.hidden;
 canvas.hidden=!isFixture;
 $('pairControls').hidden=!isPair();
 if(isPair()){renderPair();return}
 if(!isFixture){
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  setText('placeholder',source==='camera'?'Start a real capture to allow camera access.':'Start a real capture to select a tab or window.');
  return;
 }
 drawFixture(canvas,fixture);
 const counts='Delivered: '+fixture.count+' · Clicks: '+fixture.clicks;
 setText('counts',counts);
 setText('compareCounts',counts);
 canvas.setAttribute('aria-label','Parcelboard sandbox. '+counts+'. One click should add one delivery.');
}
function clearReport(){
 positionEvidence(false);reviewerUnit=null;
 $('frameControls').hidden=true;$('evidenceChoice').replaceChildren();
 for(const id of ['title','observed','expected','steps'])$(id).value='';
 $('evidenceImage').removeAttribute('src');
 $('evidenceBox').hidden=true;
 $('includeEvidence').checked=false;
 $('evidenceBox').open=false;
 $('signal').hidden=false;
 updateExportHint();
 setText('exportStatus','');
 setText('draftTag','Review first');
 setText('streamTag','Live speech + tools');
}
function confirmReplace(){
 return !ledger.current||confirm('Replace this local draft and its screenshot? Download the report first to keep your edits.');
}
function showReport(){
 const d=ledger.current;
 if(!d)return;
 $('reportEmpty').hidden=true;
 $('report').hidden=false;
 for(const id of ['title','observed','expected'])$(id).value=d[id];
 $('steps').value=d.steps.join('\n');
 $('level').value=d.severity;
 setText('revision','Revision '+d.revision);
 setText('origin',sampleMode?'Prewritten sample · No model call or credits used.':'MiniCPM-o 5.5 proposal · Check the steps and frame before sharing. Editing stops capture.');
 if(!sampleMode)setText('draftTag','Model draft');
 const evidence=frames.get(d.evidence_unit);
 $('evidenceBox').hidden=!evidence;
 $('includeEvidence').checked=false;
 $('evidenceBox').open=false;
 updateExportHint();
 if(evidence){
  $('evidenceImage').src='data:image/jpeg;base64,'+evidence;
  setText('evidenceNote',(sampleMode?'Sample screenshot':'Visual unit '+d.evidence_unit)+' · Check the frame for private data.');
 }
 previewReport();
}
function currentDraft(){
 if(!ledger.current)return null;
 return {...ledger.current,evidence_unit:reviewerUnit??ledger.current.evidence_unit,title:$('title').value,observed:$('observed').value,expected:$('expected').value,
  severity:$('level').value,steps:$('steps').value.split('\n').map(s=>s.trim()).filter(Boolean)};
}
function previewReport(){
 const d=currentDraft();
 if(!d)return;
 setText('heading',d.title);
 setText('actual',d.observed);
 setText('wanted',d.expected);
 setText('severity','Severity · '+d.severity);
 $('instructions').replaceChildren(...d.steps.map(step=>{
  const li=document.createElement('li');
  li.textContent=step;
  return li;
 }));
 setEditor(false);
}
function setEditor(edit){
 $('reader').hidden=edit;
 $('editor').hidden=!edit;
 $('read').setAttribute('aria-pressed',String(!edit));
 $('edit').setAttribute('aria-pressed',String(edit));
}
const TYPED_SECONDS=35;
const TYPED_PROMPT='The operator is typing. Audio input is silent. Observe frames but wait for the first typed operator event before drafting. Use visible evidence, then call draft_issue again with a replacement when the operator corrects the report. Do not claim to hear speech.';
function updateSend(){
 $('sendMessage').disabled=!state?.typed||!state.ready||!state.sent||!$('message').value.trim()||state.messages.size>=12;
}
function sendMessage(){
 const s=state,content=$('message').value.trim();
 if(!s?.typed||!s.ready||!s.sent||!content||content.length>600||s.messages.size>=12)return;
 if(performance.now()>=s.deadline){stop('Session limit reached');return}
 if(s.ws.readyState!==WebSocket.OPEN||s.ws.bufferedAmount>1500000){stop('Connection unavailable · message not sent');return}
 const event_id='operator_'+(s.messages.size+1);
 try{s.ws.send(JSON.stringify({type:'input.standalone_event',event_id,content}))}
 catch{stop('Could not send message');return}
 s.messages.add(event_id);proof.messages=s.messages.size;recordEvent('operator_sent',{number:proof.messages});
 const row=document.createElement('p');
 row.textContent=content;
 $('messages').append(row);
 $('messages').scrollTop=$('messages').scrollHeight;
 $('message').value='';
 setText('messageCount',s.messages.size+' sent · '+s.receipts.size+' received');
 updateSend();
 if(s.messages.size===12)setStatus('Message limit reached · review locally');
}
function updateControls(){
 const active=!!state;
 for(const id of ['start','sample','loadSample','key','source','inputMode'])$(id).disabled=active;
 for(const button of document.querySelectorAll('[data-setup]'))button.hidden=active||(!$('setup').hidden&&button.closest('#studio')!==null);
 $('files').hidden=!isPair();
 for(const id of ['beforeFile','afterFile','reference'])$(id).disabled=active;
 if(isPair())$('inputMode').value='typed';
 $('inputMode').disabled=active||isPair();
 $('start').disabled=active||(isPair()&&(!images.before||!images.after));
 const demo=sampleMode&&$('setup').hidden;
 $('comparison').hidden=!demo;
 $('workspace').classList.toggle('demo',demo);
 const first=demo?$('issue'):$('controls');
 if($('workspace').firstElementChild!==first)$('workspace').prepend(first);
 setText('modeHint',$('inputMode').value==='typed'?'Typed mode sends your messages and silent audio for up to 35 seconds. No microphone access.':'Voice mode sends microphone audio for up to 45 seconds.');
 $('operator').hidden=!state?.typed;
 updateSend();
 $('stop').hidden=!active;
 $('stop').disabled=!active;
 $('studio').classList.toggle('active',active);
 $('recText').textContent=state?.ready?(isPair()?'Replaying':state.typed?'Streaming':'Recording'):active?'Connecting':'Idle';
 $('recDot').parentElement.classList.toggle('live',!!state?.ready);
 draw();
}
function resetSession(){proof=null;renderProof();clearReport();$('messages').replaceChildren();$('message').value='';setText('messageCount','0 sent');setText('committed','0');ledger=new DraftLedger();frames=new Map();logs=[];$('timeline').replaceChildren();$('reportEmpty').hidden=false;$('report').hidden=true;setText('transcript','Waiting for the model…');setText('units','0');setText('audioCount','0');sampleMode=false;setText('modeTag','LIVE MODE');setText('studioHeading','Capture a walkthrough');fixture.reset();draw()}
function stop(reason='Stopped · review locally'){const s=state;state=null;if(s){proof.endedAt=new Date().toISOString();proof.stopReason=reason;recordEvent('stopped');clearTimeout(s.connectTimeout);clearTimeout(s.timer);clearTimeout(s.hardTimer);for(const t of [...(s.mic?.getTracks()||[]),...(s.visual?.getTracks()||[])])t.stop();try{s.proc?.disconnect();s.source?.disconnect();s.gain?.disconnect();s.captureCtx?.close().catch(()=>{});s.playCtx?.close().catch(()=>{})}catch{}if(s.ws){try{if(s.ws.readyState===WebSocket.OPEN)s.ws.send(JSON.stringify({type:'session.close'}));s.ws.close(1000,'client_stop')}catch{}}}video.srcObject=null;video.hidden=true;canvas.hidden=false;setStatus(reason);if(s){
 const review=!!ledger.current;
 $('setup').hidden=review;
 if(review)reviewFrames(s);
 else $('setup').append($('status'));
 setText('modeTag',s.ready?'SESSION ENDED':'NOT CONNECTED');
 setText('studioHeading',review?'Review the draft and evidence':'Set up live capture');
 }updateControls()}
function captureFrame(){if(isPair()){renderPair()}else if($('source').value==='fixture'){drawFixture(canvas,fixture)}else{if(video.readyState>=2){const c=canvas.getContext('2d'),scale=Math.min(640/video.videoWidth,360/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;c.fillStyle='#15191a';c.fillRect(0,0,640,360);c.drawImage(video,(640-w)/2,(360-h)/2,w,h)}else if(!state?.lastFrame)return null}const jpeg=canvas.toDataURL('image/jpeg',.8).split(',')[1];return jpeg}
function playAudio(s,e){if(!e.audio||!s.playCtx)return;try{const samples=decodePcm(e.audio);if(samples.length===0)return;const ctx=s.playCtx,rate=e.sample_rate===24000?24000:24000,buffer=ctx.createBuffer(1,samples.length,rate);buffer.copyToChannel(samples,0);const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ctx.destination);const at=Math.max(ctx.currentTime+.14,s.nextAudio);s.nextAudio=at+buffer.duration;node.start(at);s.audio++;setText('audioCount',String(s.audio))}catch{log('Model audio chunk could not be played')}}
function event(s,e){if(state!==s||(!s.ready&&e.type?.startsWith('response.')))return;switch(e.type){
 case 'session.queued':case 'session.queue_update':setStatus('Waiting for available ModelBest capacity');break;
 case 'session.created':{
  if(s.ready)return;
  const config=e.session_config;
  proof.createdAt=new Date().toISOString();
  const reported=config?.model??config?.model_id??e.model;
  proof.reportedModel=reported===MODEL?MODEL:reported?'different':null;
  proof.fc=typeof config?.fc_duplex==='boolean'?config.fc_duplex:null;
  proof.mode=['omni','audio'].includes(config?.mode)?config.mode:null;
  proof.generateAudio=typeof config?.generate_audio==='boolean'?config.generate_audio:null;
  fingerprint(e.session_id,proof).catch(()=>{});
  recordEvent('session.created');
  if(proof.reportedModel==='different'||config?.fc_duplex===false||config?.mode==='audio'){stop('Unexpected model configuration');return}
  s.ready=true;clearTimeout(s.connectTimeout);
  const seconds=s.typed?TYPED_SECONDS:CAP_SECONDS;
  s.deadline=performance.now()+seconds*1000;
  setStatus(s.typed?'Connected · typed messages enabled':'Connected · listening');
  log('Model session created · '+MODEL);
  setText('transcript',s.typed?'Waiting for model reply…':'Listening. Describe what you see.');
  setText('modeTag','MODEL SESSION · '+MODEL+' REQUESTED');
  updateControls();
  s.hardTimer=setTimeout(()=>{if(state===s)stop(seconds+'-second limit reached · review locally')},seconds*1000);
  if(s.typed)typedTick(s);
  break;
 }
 case 'response.unit.started':{
  if(Array.isArray(e.tool_events))for(const item of e.tool_events){
   if(item?.type==='tool_result'&&s.results.has(item.tool_call_id)&&!s.resultsAck.has(item.tool_call_id)){
    s.resultsAck.add(item.tool_call_id);proof.resultsAck=s.resultsAck.size;
    recordEvent('tool_result_received',{unit:Number.isInteger(e.unit_index)?e.unit_index:null,revision:s.results.get(item.tool_call_id)});
   }
  }
  if(s.typed&&Array.isArray(e.standalone_events)){
   for(const item of e.standalone_events)if(s.messages.has(item?.event_id))s.receipts.add(item.event_id);
   if(proof.acknowledged!==s.receipts.size){
    proof.acknowledged=s.receipts.size;
    recordEvent('operator_received',{unit:Number.isInteger(e.unit_index)?e.unit_index:null,total:proof.acknowledged});
   }
   setText('messageCount',s.messages.size+' sent · '+s.receipts.size+' received');
  }
  break;
 }
 case 'response.spoken.delta':{
  const text=Array.isArray(e.steps)?e.steps.filter(x=>x?.kind==='text'&&typeof x.text==='string').map(x=>x.text).join(''):'';
  if(text){s.partial+=text;setText('transcript',s.complete+s.partial);$('transcript').scrollTop=$('transcript').scrollHeight}
  playAudio(s,e);break;
 }
 case 'response.spoken.end':
  if(e.reason==='turn_eos'){
   s.complete+=((typeof e.full_text==='string'&&e.full_text)||s.partial)+'\n';s.partial='';
   setText('transcript',s.complete);
   $('transcript').scrollTop=$('transcript').scrollHeight;
  }
  break;
 case 'response.tool_call.done':{
  const reply=ledger.apply(e,s.sent-1);
  if(!reply)break;
  try{s.ws.send(JSON.stringify(reply))}catch{stop('Connection ended');return}
  const ok=JSON.parse(reply.content).status==='draft_saved_locally';
  s.results.set(reply.tool_call_id,ok?ledger.current.revision:null);
  proof.results=s.results.size;
  if(ok){
   if(!s.complete&&!s.partial)setText('transcript','Draft received through a model tool call.');
   const d=ledger.current;
   proof.revisions=d.revision;proof.severity=d.severity;proof.evidence=d.evidence_unit;
   proof.evidenceState=s.labels.get(d.evidence_unit);
   recordEvent('draft_issue',{revision:d.revision,severity:d.severity,evidence:d.evidence_unit,frame:proof.evidenceState});
   log('Model proposed revision '+d.revision);
   showReport();
  }else{recordEvent('tool_rejected');log('Unsupported or invalid draft request')}
  break;
 }
 case 'response.unit.committed':
  if(Number.isInteger(e.unit_index)&&e.unit_index>=0&&!s.commits.has(e.unit_index)){
   s.commits.add(e.unit_index);setText('committed',String(s.commits.size));
   proof.committed=s.commits.size;recordEvent('committed',{unit:e.unit_index});
  }
  break;
 case 'error':stop('ModelBest session error · check key, quota or availability');break;
 case 'session.closed':stop('ModelBest closed the session · local draft retained');break;
 }}
function sendUnit(s,samples){
 const cap=s.typed?TYPED_SECONDS:CAP_SECONDS;
 if(state!==s||!s.ready)return false;
 if(s.sent>=cap||performance.now()>=s.deadline){stop(cap+'-second limit reached · review locally');return false}
 try{
  if(s.ws.readyState!==WebSocket.OPEN||s.ws.bufferedAmount>1500000){stop('Connection too slow · stopped to limit usage');return false}
  const frame=captureFrame();
  if(!frame){stop('No visible frame · stopped');return false}
  const i=s.sent;
  s.ws.send(JSON.stringify(inputMessage(i,samples,frame)));
  const label=isPair()?frameLabel():$('source').value==='fixture'?(fixture.clicks?'after':'before'):'live';
  s.labels.set(i,label);proof.sent=i+1;recordEvent('input.append',{unit:i,frame:label});
  frames.set(i,frame);s.lastFrame=frame;s.sent++;
  setText('units',String(s.sent));
  if(i%5===0)log('Visual/audio unit '+i+' sent');
  if(i===0)updateSend();
  return true;
 }catch{stop('Could not send a capture unit');return false}
}
function typedTick(s){
 if(sendUnit(s,new Float32Array(16000))&&s.sent<TYPED_SECONDS)s.timer=setTimeout(()=>typedTick(s),1000);
}
function captureAudio(s){const ctx=s.captureCtx,rate=Math.round(ctx.sampleRate),source=ctx.createMediaStreamSource(s.mic),proc=ctx.createScriptProcessor(4096,1,1),gain=ctx.createGain();gain.gain.value=0;
 s.source=source;s.proc=proc;s.gain=gain;s.chunks=[];s.raw=0;
 proc.onaudioprocess=e=>{if(state!==s||!s.ready)return;const x=new Float32Array(e.inputBuffer.getChannelData(0));s.chunks.push(x);s.raw+=x.length;while(s.raw>=rate&&state===s){const one=new Float32Array(rate);let offset=0;while(offset<rate){const c=s.chunks[0],n=Math.min(c.length,rate-offset);one.set(c.subarray(0,n),offset);offset+=n;if(n===c.length)s.chunks.shift();else s.chunks[0]=c.subarray(n)}s.raw-=rate;if(!sendUnit(s,resample(one,rate)))return}};
 source.connect(proc);proc.connect(gain);gain.connect(ctx.destination);
}
async function start(){
 const key=$('key').value.trim();if(!key||!/^[-!#$%&'*+.\^_`|~0-9A-Za-z]+$/.test(key)){setStatus('Enter a valid ModelBest API key');return}
 if(state)return;
 const typed=$('inputMode').value==='typed';
 if(!typed&&!navigator.mediaDevices?.getUserMedia){setStatus('Microphone needs HTTPS or localhost');return}
 if(!confirmReplace())return;
 const visual={pair:'selected screenshots (controlled replay)',screen:'selected screen or tab',camera:'camera',fixture:'Parcelboard sandbox'}[$('source').value];
 const detail=typed?'typed messages and silent audio (no microphone) for up to '+TYPED_SECONDS+' seconds':'microphone audio for up to 45 seconds';
 if(!confirm('I have free credit and permission to share this app. Send my '+visual+' to ModelBest with '+detail+'?'))return;
 $('key').value='';
 if($('source').value!=='fixture'&&$('project').value==='Parcelboard demo')$('project').value='';
 setStatus('Waiting for media permission…');
 resetSession();
 if(isPair())selected='before';
 proof={requestedModel:MODEL,requestedMode:'omni',requestedFC:true,source:$('source').value,typed,
  startedAt:new Date().toISOString(),createdAt:null,endedAt:null,reportedModel:null,mode:null,fc:null,sessionHash:null,
  sent:0,committed:0,messages:0,acknowledged:0,results:0,resultsAck:0,revisions:0,evidence:null,events:[]};
 renderProof();
 const s={typed,labels:new Map(),results:new Map(),resultsAck:new Set(),ready:false,sent:0,commits:new Set(),messages:new Set(),receipts:new Set(),audio:0,nextAudio:0,complete:'',partial:''};
 state=s;
 $('message').placeholder=isPair()?'Describe the difference between the two screenshots.':'What happened and what did you expect?';
 $('signal').before($('status'));$('setup').hidden=true;
 setText('studioHeading',isPair()?'Captured-screen replay':typed?'Show the bug and type your report':'Show the bug and describe it');
 setText('streamTag','Model response');
 setText('modeTag','CONNECTING TO MODELBEST');
 updateControls();goToStudio();$('stop').focus({preventScroll:true});try{
 if(!typed)s.captureCtx=new AudioContext();s.playCtx=new AudioContext();await Promise.all([s.captureCtx?.resume(),s.playCtx.resume()]);if(state!==s)return;
 const src=$('source').value;if(src==='screen'){if(!navigator.mediaDevices.getDisplayMedia)throw new Error('Screen share unavailable on this device; use camera or sandbox');s.visual=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})}else if(src==='camera'){s.visual=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})}
 if(state!==s){s.visual?.getTracks().forEach(t=>t.stop());return}
 if(!typed){
 s.mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
 if(state!==s){s.mic.getTracks().forEach(t=>t.stop());return}
 const micTrack=s.mic.getAudioTracks()[0];
 if(!micTrack||micTrack.readyState==='ended'){stop('Microphone unavailable');return}
 micTrack.addEventListener('ended',()=>{if(state===s)stop('Microphone sharing ended')},{once:true});
 }
 if(s.visual){
  const track=s.visual.getVideoTracks()[0];
  if(!track||track.readyState==='ended'){stop('Screen/camera sharing ended');return}
  track.addEventListener('ended',()=>{if(state===s)stop('Screen/camera sharing ended')},{once:true});
  video.srcObject=s.visual;video.hidden=false;$('placeholder').hidden=true;canvas.hidden=true;
  await video.play();if(state!==s)return;
 }
 if(!typed)captureAudio(s);
 setStatus('Connecting to ModelBest…');s.ws=new WebSocket(ENDPOINT,['map.realtime','map-api-key.'+key]);$('key').value='';s.connectTimeout=setTimeout(()=>{if(state===s)stop('ModelBest did not create a session within 35 seconds')},35000);
 s.ws.onopen=()=>{if(state!==s){s.ws.close();return}s.ws.send(JSON.stringify(initMessage(typed?TYPED_PROMPT+(reference()?' This is a controlled local screenshot comparison. The first image is the observed defect. The second is an expected reference. Use a zero-based unit from the observed image for evidence.':''):'')));log('FC duplex initialization sent');};
 s.ws.onmessage=m=>{if(state!==s)return;try{
  const data=JSON.parse(m.data);
  if(data.type==='session.created'&&typeof data.session_id==='string'&&data.session_id)s.privateId=data.session_id;
  if(s.privateId&&data.type?.startsWith('response.')&&JSON.stringify([data.call,data.full_text,data.steps]).includes(s.privateId)){
   stop('Unexpected session data · session stopped');return
  }
  if(JSON.stringify(data).includes(key)){stop('Unexpected authentication data · session stopped');return}
  event(s,data)
 }catch{log('Invalid server event ignored')}};
 s.ws.onerror=()=>{if(state===s)stop('ModelBest connection failed · check key, quota, or availability')};
 s.ws.onclose=()=>{if(state===s)stop('Connection ended · local draft retained')};
 }catch(e){if(state===s)stop('Could not start capture · check media permissions and connection')}
}
for(const side of ['before','after']){
 $(side+'File').addEventListener('change',()=>chooseImage(side));
 $(side==='before'?'showBefore':'showAfter').addEventListener('click',()=>{selected=side;draw()});
}
$('inputMode').addEventListener('change',updateControls);
$('reference').addEventListener('change',updateControls);
$('message').addEventListener('input',updateSend);
$('sendMessage').addEventListener('click',sendMessage);
$('start').addEventListener('click',start);$('stop').addEventListener('click',()=>stop());$('source').addEventListener('change',updateControls);
for(const id of ['fixtureAction','canvasAction'])$(id).addEventListener('click',()=>{fixture.markDelivered();draw()});$('fixtureReset').addEventListener('click',()=>{fixture.reset();draw()});
function goToStudio(){
 $('studio').focus({preventScroll:true});
 $('studio').scrollIntoView({block:'start'});
}
for(const button of document.querySelectorAll('[data-setup]'))button.addEventListener('click',()=>{
 positionEvidence(false);
 $('setup').hidden=false;
 $('setup').append($('status'));
 if(sampleMode)$('signal').hidden=true;
 setText('studioHeading','Set up live capture');
 setText('modeTag',sampleMode?'SAMPLE DRAFT · LIVE SETUP':'LIVE SETUP');
 setStatus('Ready · not connected');
 updateControls();
 goToStudio();
});
function loadSample(){
 if(!confirmReplace())return;
 resetSession();
 sampleMode=true;
 $('key').value='';
 $('project').value='Parcelboard demo';
 $('setup').hidden=true;
 $('comparison').before($('status'));
 $('signal').hidden=true;
 $('beforeClick').setAttribute('aria-pressed','false');
 $('afterClick').setAttribute('aria-pressed','true');
 setText('studioHeading','One click, two deliveries');
 setText('draftTag','Simulated');
 setText('streamTag','Simulated');
 $('source').value='fixture';setText('modeTag','SAMPLE · NOT MODEL');fixture.markDelivered();draw();frames.set(0,canvas.toDataURL('image/jpeg',.8).split(',')[1]);ledger.apply({tool_call_id:'sample-only',call:{name:'draft_issue',arguments:{title:'Delivery count increments twice on one click',observed:'A single click on Mark delivered increases the count from 0 to 2.',expected:'One click should increase the delivered count by exactly one.',steps:['Open the local Parcelboard sandbox.','Click Mark delivered once.','Compare the delivered count with the click counter.'],severity:'medium',evidence_unit:0}}},0);showReport();setText('transcript','SIMULATED SAMPLE — this prewritten draft shows the interface. No model call occurred.');setStatus('No model call occurred · no data sent');log('Local sandbox only · no data sent');updateControls();
 goToStudio();
}
for(const id of ['beforeClick','afterClick'])$(id).addEventListener('click',()=>{
 const after=id==='afterClick';
 fixture.reset();
 if(after)fixture.markDelivered();
 draw();
 $('beforeClick').setAttribute('aria-pressed',String(!after));
 $('afterClick').setAttribute('aria-pressed',String(after));
});
$('sample').addEventListener('click',loadSample);
$('loadSample').addEventListener('click',loadSample);
$('read').addEventListener('click',previewReport);
$('edit').addEventListener('click',()=>{
 if(state)stop('Manual editing · session stopped');
 setEditor(true);
 $('title').focus();
});
function updateExportHint(){
 setText('exportHint',$('includeEvidence').checked?'JSON includes a screenshot. Markdown stays text only.':'Text only. Nothing is posted.');
 setText('exportStatus','');
}
$('includeEvidence').addEventListener('change',updateExportHint);
function reportText(){
 const text=markdown(currentDraft(),{sample:sampleMode});
 if(sampleMode||!ledger.current)return text;
 return text+'\nModel-selected unit '+ledger.current.evidence_unit+'. '+
  (reviewerUnit===null?'No reviewer override.':'Reviewer selected unit '+reviewerUnit+' for this export.')+'\n';
}
$('copy').addEventListener('click',async()=>{
 try{
  await navigator.clipboard.writeText(reportText());
  setText('exportStatus','Markdown copied. Nothing posted.');
 }catch{setText('exportStatus','Clipboard unavailable. Use Save .md instead.')}
});
function save(body,type,extension){
 const url=URL.createObjectURL(new Blob([body],{type}));
 const a=document.createElement('a');
 a.href=url;
 a.download=(sampleMode?'reprocam-sample.':'reprocam-report.')+extension;
 a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('saveMarkdown').addEventListener('click',()=>{
 save(reportText(),'text/markdown;charset=utf-8','md');
 setText('exportStatus','Markdown download requested without screenshot.');
});
$('download').addEventListener('click',()=>{
 const d=currentDraft(),f=$('includeEvidence').checked?frames.get(d.evidence_unit):null;
 const data={project:$('project').value,source:sampleMode?'simulated_sample':'user_session',
  model:sampleMode?null:MODEL,session:sampleMode?null:proof,model_selected_unit:sampleMode?null:ledger.current.evidence_unit,reviewer_selected_unit:reviewerUnit,report:reportText(),draft:d,evidence_jpeg_base64:f||null};
 save(JSON.stringify(data,null,2),'application/json','json');
 setText('exportStatus',f?'JSON download requested with screenshot.':'JSON download requested without screenshot.');
});
for(const id of ['title','observed','expected','steps','level','project'])$(id).addEventListener('input',()=>{
 setText('exportStatus','');
 if(state){stop('Manual editing · session stopped');log('Manual edits retained')}
});
$('replay').addEventListener('click',()=>{
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  const before=$('result').textContent==='2';
  setText('result',before?'0':'2');
  setText('replay',before?'Show after':'Show before');
  document.querySelector('.mini-report').style.visibility=before?'hidden':'';
  document.querySelector('.arrow').style.visibility=before?'hidden':'';
  return;
 }
 setText('result','2');
 document.querySelector('.mini-report').style.visibility='';
 document.querySelector('.arrow').style.visibility='';
 const scene=document.querySelector('.scene');
 scene.classList.remove('playing');
 void scene.offsetWidth;
 scene.classList.add('playing');
});
window.addEventListener('pagehide',()=>{$('key').value='';stop()});
updateControls();

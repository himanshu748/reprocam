import {MODEL,ENDPOINT,CAP_SECONDS,initMessage,inputMessage,resample,decodePcm,DraftLedger,markdown} from './protocol.js';
import {ParcelFixture,drawFixture} from './fixture.js';
const $=id=>document.getElementById(id);
const fixture=new ParcelFixture(),canvas=$('capture'),video=$('preview');
let state=null,ledger=new DraftLedger(),frames=new Map(),sampleMode=false,logs=[];
function setText(id,s){$(id).textContent=s}
function setStatus(s){setText('status',s)}
function log(s){logs.push(s);logs=logs.slice(-12);$('timeline').replaceChildren(...logs.map(t=>{const el=document.createElement('span');el.textContent=t;return el}));$('timeline').scrollTop=$('timeline').scrollHeight}
function draw(){
 const source=$('source').value,isFixture=source==='fixture';
 setText('sourceTag',(isFixture?'SANDBOX':source.toUpperCase())+' / 640 × 360');
 $('fixtureControls').hidden=!isFixture;
 $('canvasAction').hidden=!isFixture;
 $('placeholder').hidden=isFixture||!video.hidden;
 canvas.hidden=!isFixture;
 if(!isFixture){
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  setText('placeholder',source==='camera'?'Start a real capture to allow camera access.':'Start a real capture to select a tab or window.');
  return;
 }
 drawFixture(canvas,fixture);
 const counts='Delivered: '+fixture.count+' · Clicks: '+fixture.clicks;
 setText('counts',counts);
 canvas.setAttribute('aria-label','Parcelboard sandbox. '+counts+'. One click should add one delivery.');
}
function clearReport(){
 for(const id of ['title','observed','expected','steps'])$(id).value='';
 $('evidenceImage').removeAttribute('src');
 $('evidenceBox').hidden=true;
 $('includeEvidence').checked=false;
 setText('exportStatus','');
 setText('draftTag','Review first');
 setText('streamTag','Live speech + tools');
}
function confirmReplace(){
 return !ledger.current||confirm('Replace this local draft and its screenshot? Download the report first to keep your edits.');
}
function showReport(){const d=ledger.current;if(!d)return;$('reportEmpty').hidden=true;$('report').hidden=false;$('title').value=d.title;$('observed').value=d.observed;$('expected').value=d.expected;$('steps').value=d.steps.join('\n');setText('revision','Revision '+d.revision);setText('severity','Severity: '+d.severity);const evidence=frames.get(d.evidence_unit);$('evidenceBox').hidden=!evidence;if(evidence){$('evidenceImage').src='data:image/jpeg;base64,'+evidence;setText('evidenceNote','Unit '+d.evidence_unit+' · review screenshot before sharing')}}
function currentDraft(){if(!ledger.current)return null;return {...ledger.current,title:$('title').value,observed:$('observed').value,expected:$('expected').value,steps:$('steps').value.split('\n').map(s=>s.trim()).filter(Boolean)}}
function updateControls(){const active=!!state;$('start').disabled=active;$('sample').disabled=active;$('stop').disabled=!active;$('key').disabled=active;$('source').disabled=active;$('recText').textContent=state?.ready?'Recording':active?'Connecting':'Idle';$('recDot').parentElement.classList.toggle('live',!!state?.ready);draw()}
function resetSession(){clearReport();ledger=new DraftLedger();frames=new Map();logs=[];$('timeline').replaceChildren();$('reportEmpty').hidden=false;$('report').hidden=true;setText('transcript','Waiting for the model…');setText('units','0');setText('audioCount','0');sampleMode=false;setText('modeTag','LIVE MODE');fixture.reset();draw()}
function stop(reason='Stopped · review locally'){const s=state;state=null;if(s){clearTimeout(s.connectTimeout);clearTimeout(s.timer);clearTimeout(s.hardTimer);for(const t of [...(s.mic?.getTracks()||[]),...(s.visual?.getTracks()||[])])t.stop();try{s.proc?.disconnect();s.source?.disconnect();s.gain?.disconnect();s.captureCtx?.close().catch(()=>{});s.playCtx?.close().catch(()=>{})}catch{}if(s.ws){try{if(s.ws.readyState===WebSocket.OPEN)s.ws.send(JSON.stringify({type:'session.close'}));s.ws.close(1000,'client_stop')}catch{}}}video.srcObject=null;video.hidden=true;canvas.hidden=false;setStatus(reason);updateControls()}
function captureFrame(){if($('source').value==='fixture'){drawFixture(canvas,fixture)}else{if(video.readyState>=2){const c=canvas.getContext('2d'),scale=Math.min(640/video.videoWidth,360/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;c.fillStyle='#15191a';c.fillRect(0,0,640,360);c.drawImage(video,(640-w)/2,(360-h)/2,w,h)}else if(!state?.lastFrame)return null}const jpeg=canvas.toDataURL('image/jpeg',.8).split(',')[1];return jpeg}
function playAudio(s,e){if(!e.audio||!s.playCtx)return;try{const samples=decodePcm(e.audio);if(samples.length===0)return;const ctx=s.playCtx,rate=e.sample_rate===24000?24000:24000,buffer=ctx.createBuffer(1,samples.length,rate);buffer.copyToChannel(samples,0);const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ctx.destination);const at=Math.max(ctx.currentTime+.14,s.nextAudio);s.nextAudio=at+buffer.duration;node.start(at);s.audio++;setText('audioCount',String(s.audio))}catch{log('Model audio chunk could not be played')}}
function event(s,e){if(state!==s)return;switch(e.type){
 case 'session.queued':case 'session.queue_update':setStatus('Waiting for available ModelBest capacity');break;
 case 'session.created':if(s.ready)return;s.ready=true;clearTimeout(s.connectTimeout);s.started=performance.now();setStatus('Connected · listening');log('Model session created · '+MODEL);setText('transcript','Listening. Describe what you see.');updateControls();s.hardTimer=setTimeout(()=>stop('45-second limit reached · review locally'),CAP_SECONDS*1000+1000);break;
 case 'response.spoken.delta': {let text=(e.steps||[]).filter(x=>x?.kind==='text').map(x=>x.text).join('');if(text){if(!s.spoken){setText('transcript','');s.spoken=true}$('transcript').textContent+=text;$('transcript').scrollTop=$('transcript').scrollHeight}playAudio(s,e);break}
 case 'response.spoken.end':if(e.reason==='turn_eos'||e.reason==='listen'){$('transcript').textContent+='\n';break}break;
 case 'response.tool_call.done':{const reply=ledger.apply(e,s.sent-1);if(reply){try{s.ws.send(JSON.stringify(reply))}catch{stop('Connection ended');return}const ok=JSON.parse(reply.content).status==='draft_saved_locally';log(ok?'Model proposed revision '+ledger.current.revision:'Unsupported or invalid draft request');if(ok){if(s.edited){log('A new model proposal arrived; manual draft preserved. Stop and review.');stop('Model proposed an update; manual edits preserved')}else showReport()}}break}
 case 'response.unit.committed':s.committed++;break;
 case 'error':stop('ModelBest error · '+String(e.error?.code||e.code||'session failure').slice(0,60));break;
 case 'session.closed':stop('Session closed · '+String(e.reason||'closed').slice(0,70));break;
 }}
function captureAudio(s){const ctx=s.captureCtx,rate=Math.round(ctx.sampleRate),source=ctx.createMediaStreamSource(s.mic),proc=ctx.createScriptProcessor(4096,1,1),gain=ctx.createGain();gain.gain.value=0;
 s.source=source;s.proc=proc;s.gain=gain;s.chunks=[];s.raw=0;
 proc.onaudioprocess=e=>{if(state!==s||!s.ready)return;const x=new Float32Array(e.inputBuffer.getChannelData(0));s.chunks.push(x);s.raw+=x.length;while(s.raw>=rate&&state===s){const one=new Float32Array(rate);let offset=0;while(offset<rate){const c=s.chunks[0],n=Math.min(c.length,rate-offset);one.set(c.subarray(0,n),offset);offset+=n;if(n===c.length)s.chunks.shift();else s.chunks[0]=c.subarray(n)}s.raw-=rate;if(s.sent>=CAP_SECONDS){stop('45-second limit reached · review locally');return}try{if(s.ws.bufferedAmount>1500000){stop('Connection too slow · stopped to limit usage');return}const f=captureFrame()||s.lastFrame;if(!f){stop('No visible frame · stopped');return}s.lastFrame=f;const i=s.sent;s.ws.send(JSON.stringify(inputMessage(i,resample(one,rate),f)));frames.set(i,f);s.sent++;setText('units',String(s.sent));if(i%5===0)log('Visual/audio unit '+i+' sent')}catch{stop('Could not send a capture unit');return}}};
 source.connect(proc);proc.connect(gain);gain.connect(ctx.destination);
}
async function start(){
 const key=$('key').value.trim();if(!key||!/^[-!#$%&'*+.\^_`|~0-9A-Za-z]+$/.test(key)){setStatus('Enter a valid ModelBest API key');return}
 if(!navigator.mediaDevices?.getUserMedia){setStatus('Microphone needs HTTPS or localhost');return}
 if(!confirmReplace())return;
 if(!confirm('Start a real ModelBest session for at most 45 seconds? Only use available free credits. Your selected screen/camera and microphone are sent to ModelBest.'))return;
 resetSession();const s={ready:false,sent:0,committed:0,audio:0,nextAudio:0,spoken:false};state=s;updateControls();try{
 s.captureCtx=new AudioContext();s.playCtx=new AudioContext();await Promise.all([s.captureCtx.resume(),s.playCtx.resume()]);if(state!==s)return;
 const src=$('source').value;if(src==='screen'){if(!navigator.mediaDevices.getDisplayMedia)throw new Error('Screen share unavailable on this device; use camera or sandbox');s.visual=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})}else if(src==='camera'){s.visual=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})}
 if(state!==s){s.visual?.getTracks().forEach(t=>t.stop());return}
 s.mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
 if(state!==s){s.mic.getTracks().forEach(t=>t.stop());return}
 if(s.visual){
  const track=s.visual.getVideoTracks()[0];
  if(!track||track.readyState==='ended'){stop('Screen/camera sharing ended');return}
  track.addEventListener('ended',()=>{if(state===s)stop('Screen/camera sharing ended')},{once:true});
  video.srcObject=s.visual;video.hidden=false;$('placeholder').hidden=true;canvas.hidden=true;
  await video.play();if(state!==s)return;
 }
 captureAudio(s);setStatus('Connecting to ModelBest…');s.ws=new WebSocket(ENDPOINT,['map.realtime','map-api-key.'+key]);$('key').value='';s.connectTimeout=setTimeout(()=>{if(state===s)stop('ModelBest did not create a session within 35 seconds')},35000);
 s.ws.onopen=()=>{if(state!==s){s.ws.close();return}s.ws.send(JSON.stringify(initMessage()));log('FC duplex initialization sent');};
 s.ws.onmessage=m=>{if(state!==s)return;try{event(s,JSON.parse(m.data))}catch{log('Invalid server event ignored')}};
 s.ws.onerror=()=>{if(state===s)stop('ModelBest connection failed · check key, quota, or availability')};
 s.ws.onclose=()=>{if(state===s)stop('Connection ended · local draft retained')};
 }catch(e){if(state===s)stop(String(e.message||'Media permission denied').slice(0,180))}
}
$('start').addEventListener('click',start);$('stop').addEventListener('click',()=>stop());$('source').addEventListener('change',updateControls);
for(const id of ['fixtureAction','canvasAction'])$(id).addEventListener('click',()=>{fixture.markDelivered();draw()});$('fixtureReset').addEventListener('click',()=>{fixture.reset();draw()});
$('sample').addEventListener('click',()=>{
 if(!confirmReplace())return;
 resetSession();sampleMode=true;$('includeEvidence').checked=true;
 setText('draftTag','Simulated');
 setText('streamTag','Simulated');
 $('source').value='fixture';setText('modeTag','SAMPLE · NOT MODEL');fixture.markDelivered();draw();frames.set(0,canvas.toDataURL('image/jpeg',.8).split(',')[1]);ledger.apply({tool_call_id:'sample-only',call:{name:'draft_issue',arguments:{title:'Delivery count increments twice on one click',observed:'A single click on Mark delivered increases the count from 0 to 2.',expected:'One click should increase the delivered count by exactly one.',steps:['Open the local Parcelboard sandbox.','Click Mark delivered once.','Compare the delivered count with the click counter.'],severity:'medium',evidence_unit:0}}},0);showReport();setText('transcript','SIMULATED SAMPLE — this prewritten draft shows the interface. No model call occurred.');setStatus('Sample complete · no credits used');log('Local sandbox only · no data sent');updateControls();
 if(matchMedia('(max-width:650px)').matches)$('fixtureAction').focus();
});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(markdown(currentDraft(),{sample:sampleMode}));setText('exportStatus','Markdown copied. Nothing posted.')}catch{setText('exportStatus','Clipboard unavailable. Download the JSON report instead.')}});
$('download').addEventListener('click',()=>{const d=currentDraft(),f=$('includeEvidence').checked?frames.get(d.evidence_unit):null;const data={project:$('project').value,source:sampleMode?'simulated_sample':'user_session',model:sampleMode?null:MODEL,report:markdown(d,{sample:sampleMode}),evidence_jpeg_base64:f||null};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='reprocam-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setText('exportStatus',f?'JSON download requested with screenshot.':'JSON download requested without screenshot.')});
for(const id of ['title','observed','expected','steps'])$(id).addEventListener('input',()=>{if(state){stop('Manual editing · session stopped');log('Manual edits retained')}});window.addEventListener('pagehide',()=>{$('key').value='';stop()});draw();updateControls();

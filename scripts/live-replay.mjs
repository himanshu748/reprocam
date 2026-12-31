// Explicit, single-session verification against ModelBest. Only the local Parcelboard toy app is sent.
// Silent one-second audio units + synthetic app screen captures + typed operator events. Not a narrated live run.
import WebSocket from 'ws';
import fs from 'node:fs';
import {MODEL,ENDPOINT,initMessage,inputMessage,decodePcm,DraftLedger,markdown} from '../web/protocol.js';
const key=process.env.MODELBEST_API_KEY;if(!key){console.error('ModelBest secret is not configured');process.exit(2)}
if(process.env.REPROCAM_FREE_CREDIT_CONFIRMED!=='true'){console.error('Free-credit test not confirmed; no request made');process.exit(2)}
const before=fs.readFileSync('fixtures/before.b64','utf8').trim(),after=fs.readFileSync('fixtures/after.b64','utf8').trim();
const dir='replay-evidence';fs.mkdirSync(dir,{recursive:true});
const ledger=new DraftLedger();const audio=[];const transcript=[];const events=[];let sent=0,committed=0,opened=false,ready=false,closing=false,finished=false,reason='unknown',timer,hardTimer,initTimer,firstReadyAt=0,correctionSent=false,initialRequestSent=false;
const ws=new WebSocket(ENDPOINT,{headers:{Authorization:'Bearer '+key},handshakeTimeout:15000,maxPayload:5*1024*1024,perMessageDeflate:false});
const note=(type,fields={})=>events.push({at:Date.now(),type,...fields});
function safeSend(x){if(ws.readyState!==WebSocket.OPEN) return false;ws.send(JSON.stringify(x));return true}
function external(content,id){if(safeSend({type:'input.standalone_event',event_id:id,content})){note('operator_event',{id,content});return true}return false}
function wav(samples){const n=samples.reduce((s,x)=>s+x.length,0),buf=Buffer.alloc(44+n*2);buf.write('RIFF',0);buf.writeUInt32LE(36+n*2,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(24000,24);buf.writeUInt32LE(48000,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*2,40);let i=44;for(const a of samples)for(const x of a){buf.writeInt16LE(Math.round(Math.max(-1,Math.min(1,x))*32767),i);i+=2}return buf}
function save(){if(finished)return;finished=true;clearInterval(timer);clearTimeout(hardTimer);clearTimeout(initTimer);
const report={model:MODEL,provider:'ModelBest official realtime API',mode:'FC duplex Omni',method:'Scripted replay of a local, intentionally defective demo with silent PCM and typed operator events, not human narration',sessionCreated:ready,unitsSent:sent,unitsCommitted:committed,actualToolRevisions:ledger.revisions.length,audioChunks:audio.length,initialRequestSent,correctionSent,reason,report:ledger.current,transcript:transcript.join(''),events};
fs.writeFileSync(dir+'/run.json',JSON.stringify(report,null,2));if(ledger.current)fs.writeFileSync(dir+'/issue.md',markdown(ledger.current));if(audio.length)fs.writeFileSync(dir+'/model-voice.wav',wav(audio));
fs.copyFileSync('fixtures/before.jpg',dir+'/before.jpg');fs.copyFileSync('fixtures/after.jpg',dir+'/after.jpg');
console.log(JSON.stringify({model:MODEL,sessionCreated:ready,unitsSent:sent,unitsCommitted:committed,revisions:ledger.revisions.length,audioChunks:audio.length,reason}));process.exitCode=ready&&ledger.current?0:1;}
function stop(r){if(closing)return;closing=true;reason=r;clearInterval(timer);if(ws.readyState===WebSocket.OPEN){safeSend({type:'session.close'});setTimeout(()=>{try{ws.close()}catch{};save()},3500)}else{try{ws.terminate()}catch{};save()}}
hardTimer=setTimeout(()=>stop('bounded 75-second wall deadline'),75000);
ws.on('open',()=>{opened=true;note('websocket_open');safeSend(initMessage('This is a bounded scripted QA replay. The app sends silent PCM, real local screen snapshots and explicit typed operator events. Initially observe but do not draft until the first operator QA event. Use the visual frames as evidence, and respond to the subsequent correction by calling draft_issue again. Do not claim you heard human speech.'));initTimer=setTimeout(()=>stop('session creation timed out'),35000)});
ws.on('message',raw=>{let e;try{e=JSON.parse(raw.toString())}catch{return}const type=e.type||'unknown';
 if(type==='session.created'&&!ready){ready=true;firstReadyAt=Date.now();clearTimeout(initTimer);note(type,{effective_model:MODEL});const sendUnit=()=>{if(closing||!ready)return;const i=sent;if(i>=36){stop('36 one-second input units reached');return}
  if(i===6){initialRequestSent=external('QA operator: I clicked Mark delivered once. Please draft the issue using the visible before-and-after counts. Expected exactly one delivery per click. Set severity to medium.','operator_initial')}
  if((i>=15&&!correctionSent&&ledger.current)||i===22&&!correctionSent){correctionSent=external('QA operator correction: This is a local training sandbox, so set severity low, not medium. Keep the observed double increment and steps unchanged. Revise the existing draft.','operator_correction')}
  if(safeSend(inputMessage(i,new Float32Array(16000),i<5?before:after))){sent++;note('input.append',{unit:i,relative_ms:Date.now()-firstReadyAt})}}
  sendUnit();timer=setInterval(sendUnit,1000);
 }else if(type==='response.unit.committed'){committed++;note(type,{unit:Number.isFinite(e.unit_index)?e.unit_index:null})}
 else if(type==='response.tool_call.done'){const reply=ledger.apply(e,sent-1);if(reply){safeSend(reply);const success=JSON.parse(reply.content).status==='draft_saved_locally';note(type,{tool:'draft_issue',accepted:success,revision:success?ledger.current.revision:null});if(success)fs.writeFileSync(dir+'/draft-'+ledger.current.revision+'.json',JSON.stringify(ledger.current,null,2))}}
 else if(type==='response.spoken.delta'){const spoken=(e.steps||[]).filter(x=>x?.kind==='text'&&typeof x.text==='string').map(x=>x.text).join('');if(spoken)transcript.push(spoken.slice(0,2000));if(e.audio){try{audio.push(decodePcm(e.audio));note(type,{audio:true})}catch{note('audio_decode_failed')}}}
 else if(type==='response.spoken.end')note(type,{reason:String(e.reason||'').slice(0,60)});
 else if(type==='session.queued'||type==='session.queue_update')note(type);
 else if(type==='error'){note(type,{code:String(e.error?.code||e.code||'unknown').slice(0,100)});stop('provider error '+String(e.error?.code||e.code||'unknown').slice(0,70))}
 else if(type==='session.closed'){note(type,{reason:String(e.reason||'').slice(0,60)});reason=String(e.reason||reason).slice(0,80);closing=true;save();try{ws.close()}catch{}}
});
ws.on('unexpected-response',(_req,res)=>{note('handshake_rejected',{http_status:res.statusCode});res.resume();stop('provider HTTP '+res.statusCode)});
ws.on('error',()=>{note('websocket_error',{opened});stop(opened?'connection error':'handshake error')});
ws.on('close',()=>{if(!closing)reason='socket closed before client requested close';save()});

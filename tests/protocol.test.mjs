import test from 'node:test';import assert from 'node:assert/strict';
import {MODEL,ENDPOINT,initMessage,inputMessage,pcmBase64,decodePcm,resample,validateDraft,DraftLedger,markdown,CAP_SECONDS} from '../web/protocol.js';
import {ParcelFixture} from '../web/fixture.js';
const draft={title:'Double increment',observed:'Counter goes from zero to two',expected:'Counter increases by one',steps:['Click once'],severity:'medium',evidence_unit:0};
const call=(id,d)=>({type:'response.tool_call.done',tool_call_id:id,call:{name:'draft_issue',arguments:d}});
test('official FC protocol selects exact model and one local tool',()=>{const m=initMessage();assert.equal(MODEL,'MiniCPM-o-5.5');assert.match(ENDPOINT,/mode=omni/);assert.equal(m.payload.fc_duplex,true);assert.equal(m.payload.system.tools.length,1);assert.equal(m.payload.system.tools[0].function.name,'draft_issue')});
test('float32 LE PCM exact size and round trip',()=>{let a=new Float32Array(16000);a[10]=.25;const b=pcmBase64(a);assert.equal(Buffer.from(b,'base64').length,64000);assert.equal(decodePcm(b)[10],.25)});
test('PCM non finite values normalized',()=>{const a=new Float32Array(16000);a[0]=Infinity;a[1]=NaN;a[2]=2;const x=decodePcm(pcmBase64(a));assert.deepEqual([...x.slice(0,3)],[0,0,1])});
test('resample 48k, 44.1k and 16k in exact seconds',()=>{for(const r of [48000,44100,16000]){const a=new Float32Array(r).fill(.25);const b=resample(a,r);assert.equal(b.length,16000);assert.equal(b[15999],.25)}});
test('omni requires exactly one JPEG and server cap',()=>{const m=inputMessage(0,new Float32Array(16000),'/9j/fixture');assert.equal(m.type,'input.append');assert.equal(m.input.video_frames.length,1);assert.equal(m.input.input_id,'unit_000000');assert.throws(()=>inputMessage(CAP_SECONDS,new Float32Array(16000),'/9j/fixture'));assert.throws(()=>inputMessage(0,new Float32Array(16000),'data:image/jpeg;base64,abc'))});
test('valid draft is a local proposal, not external action',()=>{const l=new DraftLedger();const result=l.apply(call('id1',draft),0);assert.equal(result.type,'input.tool_result');assert.equal(JSON.parse(result.content).needs_human_review,true);assert.equal(l.current.revision,1)});
test('duplicate tool call cannot replace draft',()=>{const l=new DraftLedger();l.apply(call('id1',draft),0);assert.equal(l.apply(call('id1',{...draft,title:'New'}),0),null);assert.equal(l.current.title,'Double increment')});
test('new tool call updates prior revision',()=>{const l=new DraftLedger();l.apply(call('id1',draft),0);l.apply(call('id2',{...draft,expected:'One per press',evidence_unit:2}),2);assert.equal(l.current.revision,2);assert.equal(l.current.expected,'One per press');assert.equal(l.revisions[0].expected,draft.expected)});
test('unsupported/malformed tools never create reports',()=>{const l=new DraftLedger();const r=l.apply({tool_call_id:'bad',call:{name:'send_github_issue',arguments:{}}},0);assert.equal(JSON.parse(r.content).status,'error');assert.equal(l.current,null);assert.throws(()=>validateDraft({...draft,steps:[]},0));assert.throws(()=>validateDraft({...draft,evidence_unit:3},2));assert.throws(()=>validateDraft({...draft,title:'x'.repeat(170)},0));assert.equal(validateDraft(draft,0).title,draft.title)});
test('markdown escapes mentions and HTML and marks sample',()=>{const x=markdown({...draft,title:'@alice <img>'});assert.ok(!x.includes('@alice'));assert.ok(!x.includes('<img>'));assert.match(x,/MiniCPM-o 5.5/);assert.match(markdown(draft,{sample:true}),/SIMULATED SAMPLE/)});
test('fixture genuinely has an intentional counter defect',()=>{const f=new ParcelFixture();f.markDelivered();assert.equal(f.clicks,1);assert.equal(f.count,2);f.reset();assert.equal(f.count,0)});

test('server parse errors and repeated notifications never generate client results',()=>{
 const ledger=new DraftLedger();
 const ev=call('server-error',draft);
 assert.equal(ledger.apply({...ev,error:'parse failed'},0),null);
 assert.equal(ledger.apply(ev,0),null);
 assert.equal(ledger.current,null);
});
test('invalid JSON receives one generic error without echoing argument text',()=>{
 const ledger=new DraftLedger(),bad=call('bad-json','invalid example');
 const result=ledger.apply(bad,0);
 assert.deepEqual(JSON.parse(result.content),{status:'error',message:'Invalid argument JSON'});
 assert.equal(ledger.apply(bad,0),null);
 assert.equal(ledger.current,null);
});
test('a correction needs a real captured unit and a fresh call ID',()=>{
 const ledger=new DraftLedger();
 ledger.apply(call('A',JSON.stringify(draft)),0);
 const correction={...draft,severity:'low',evidence_unit:2};
 assert.equal(JSON.parse(ledger.apply(call('B',correction),1).content).status,'error');
 assert.equal(ledger.apply(call('B',correction),2),null);
 assert.equal(ledger.current.severity,'medium');
 assert.equal(JSON.parse(ledger.apply(call('C',correction),2).content).revision,2);
 assert.equal(ledger.current.severity,'low');
 for(const bound of [undefined,NaN,-1,CAP_SECONDS])assert.throws(()=>validateDraft(draft,bound));
});

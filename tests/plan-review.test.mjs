import test from 'node:test';
import assert from 'node:assert/strict';
import review from '../scripts/plan-review.cjs';
const events=[4,5,6].flatMap(unit=>[{type:'input.append',unit,frame:unit<5?'before':'after'},{type:'committed',unit}]);
const corrected={
 revision:2,title:'Stale plan',observed:'The title remains beta-notifications while the body shows ALPHA Billing.',
 expected:'BETA Notifications should remain visible.',steps:['Open ALPHA Billing','Close ALPHA while loading','Open BETA Notifications','Wait for the delayed ALPHA response'],evidence_unit:5
};
const inspect=d=>review.assessPlan({...corrected,...d},events,5);
test('prior #133 failure is detected despite a low severity correction',()=>{
 const prior=inspect({severity:'low',observed:'ALPHA billing page appeared after closing BETA.',expected:'Closing BETA should prevent ALPHA from loading or displaying its content.',steps:['Open ALPHA section','Close BETA section','Observe ALPHA billing page loads with tabs and API contract'],evidence_unit:4});
 assert.equal(prior.passed,false);
 for(const name of ['noBetaClosure','betaTitle','afterFrame','exactUnit','openCloseAlphaThenOpenBeta'])assert.equal(prior.checks[name],false);
});
test('matching sequence and exact committed after frame still require human review',()=>{
 const result=inspect({});
 assert.equal(result.passed,true);assert.equal(result.requiresHumanReview,true);
 assert.equal(inspect({evidence_unit:6}).passed,false);
 assert.equal(review.assessPlan(corrected,events.filter(e=>e.type!=='committed'),5).passed,false);
});
test('contradictory observations and reversed sequence fail',()=>{
 assert.equal(inspect({steps:['Open BETA','Open ALPHA','Close ALPHA','Wait for delayed response']}).passed,false);
 assert.equal(inspect({observed:'Title changed to ALPHA Billing. The BETA details are visible.'}).passed,false);
 assert.equal(inspect({expected:'Show ALPHA Billing'}).passed,false);
 assert.equal(inspect({observed:'The title stays beta-notifications but the body switches to ALPHA Billing after closing BETA.'}).passed,false);
});
test('no empty or oversized WAV, bounded mono PCM uses original sample order',()=>{
 assert.equal(review.speechWav([]),null);
 assert.equal(review.speechWav([new Float32Array(24000*45+1)]),null);
 const wav=review.speechWav([new Float32Array([-1,0]),new Float32Array([1])]);
 assert.equal(wav.length,50);assert.equal(wav.toString('ascii',0,4),'RIFF');
 assert.equal(wav.readUInt32LE(24),24000);assert.equal(wav.readUInt16LE(22),1);
 assert.deepEqual([44,46,48].map(n=>wav.readInt16LE(n)),[-32767,0,32767]);
});

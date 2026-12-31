import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessPlan} from '../scripts/plan-review.cjs';

const dir='web/receipt/devswarm/';
const json=name=>JSON.parse(readFileSync(dir+name,'utf8'));
const receipt=json('receipt.json');
const {drafts}=json('drafts.json');

test('DevSwarm published receipt matches both guided proposals and the original captures',()=>{
 for(const file of ['before.jpg','after.jpg','proof.json']){
  assert.deepEqual(readFileSync(dir+file),readFileSync('demo/devswarm/'+file));
 }
 assert.deepEqual(drafts.map(d=>d.severity),['medium','low']);
 assert.equal(receipt.requestedUnit,5);
 assert.equal(receipt.reviewerSelectedUnit,null);
 for(const [index,d] of drafts.entries()){
  const actual=assessPlan(d,receipt.events,receipt.requestedUnit);
  assert.deepEqual(actual,receipt.assessments[index]);
  assert.equal(actual.passed,true);
  assert.equal(Object.keys(actual.checks).length,9);
  assert.match(receipt.operatorMessages[index],/evidence_unit=5/);
 }
 assert.ok(readFileSync('web/index.html','utf8').includes(drafts[1].observed));
});

test('browser evidence keeps provider reporting separate from requested configuration',()=>{
 assert.equal(receipt.requestedModel,'MiniCPM-o-5.5');
 assert.deepEqual([receipt.reportedModel,receipt.mode,receipt.fc],[null,null,null]);
 assert.equal(receipt.microphone,false);
 assert.equal(receipt.audioChunks,0);
 assert.equal('sessionHash' in receipt,false);
 for(const [type,count] of Object.entries({'input.append':33,committed:32,operator_received:2,tool_result_received:2})){
  assert.equal(receipt.events.filter(e=>e.type===type).length,count);
 }
});

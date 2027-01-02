import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildArchive} from '../web/archive.js';
const read = name => JSON.parse(readFileSync(new URL('../web/receipt/devswarm/'+name,import.meta.url)));
test('archive reflects the exact captured events, prompts and recorded revisions', () => {
  const receipt=read('receipt.json'), proposals=read('drafts.json');
  const steps=buildArchive(receipt,proposals);
  assert.equal(steps.length,6);
  assert.deepEqual(steps.map(s=>s.frame),['before','after','after','after','after','after']);
  assert.ok(steps.every((s,i)=>i===0||s.seconds>steps[i-1].seconds));
  assert.equal(steps[2].prompt,receipt.operatorMessages[0]);
  assert.equal(steps[4].prompt,receipt.operatorMessages[1]);
  assert.equal(steps[3].draft.severity,'medium');
  assert.equal(steps[5].draft.severity,'low');
  assert.equal(steps[5].draft.evidence_unit,5);
});
test('inconsistent or missing evidence never renders as a verified replay',()=>{
  const receipt=read('receipt.json'), proposals=read('drafts.json');
  proposals.drafts[1].evidence_unit=0;
  assert.throws(()=>buildArchive(receipt,proposals),/does not match/);
  assert.throws(()=>buildArchive({...receipt,events:[]},read('drafts.json')),/Missing recorded/);
});

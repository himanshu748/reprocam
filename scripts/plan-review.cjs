'use strict';
// Conservative text checks for one fixture. A human must still review the report.
function assessPlan(draft,events,requestedUnit){
 const normalize=text=>text.toLowerCase().replace(/[-_–—]/g,' ').replace(/[^\w\s.]/g,'').replace(/\s+/g,' ').trim();
 const steps=normalize(draft.steps.join('. '));
 const seen=normalize(draft.observed);
 const expected=normalize(draft.expected);
 const all=normalize([draft.title,draft.observed,draft.expected,...draft.steps].join('. '));
 const afterOpeningBeta=steps.split(/\bopen(?:ed|ing)?\b[^.]{0,35}\bbeta\b/).slice(1).join(' ');
 const evidence=events.find(e=>e.type==='input.append'&&e.unit===draft.evidence_unit);
 const checks={
  openCloseAlphaThenOpenBeta:/\bopen(?:ed|ing)?\b[^.]{0,35}\balpha\b.*\bclos(?:e|ed|ing)\b[^.]{0,35}\balpha\b.*\bopen(?:ed|ing)?\b[^.]{0,35}\bbeta\b/.test(steps),
  noBetaClosure:!/\bclos(?:e|ed|ing)\b(?:(?!\balpha\b)[^.]){0,30}\bbeta\b|\bbeta\b[^.]{0,22}\b(?:is|was|gets|got) closed\b/.test(all),
  delayedAlpha:/\b(?:delay\w*|late|pending|slow|wait\w*|arrives? last|returns? last|finishes? last)\b/.test(afterOpeningBeta)&&/\balpha\b/.test(afterOpeningBeta),
  betaTitle:!/(?:title|header|heading) (?:changes?|switches?|changed|switched) to alpha/.test(seen)&&(/\b(?:title|header|heading)\b[^.]{0,58}\bbeta\b|\bbeta\b[^.]{0,32}\b(?:title|header|heading)\b/.test(seen)),
  alphaBillingBody:/\balpha\b[^.]{0,30}\bbilling\b|\bbilling\b[^.]{0,30}\balpha\b/.test(seen)&&/\b(?:body|content|details|summary|panel|shows?|displays?|appears?)\b/.test(seen),
  betaExpected:/\bbeta\b/.test(expected)&&/\bnotifications?\b/.test(expected),
  afterFrame:evidence?.frame==='after',
  exactUnit:Number.isInteger(requestedUnit)&&draft.evidence_unit===requestedUnit,
  committed:events.some(e=>e.type==='committed'&&e.unit===draft.evidence_unit)
 };
 return {revision:draft.revision,modelSelectedUnit:draft.evidence_unit,frame:evidence?.frame??null,requestedUnit,checks,
  passed:Object.values(checks).every(Boolean),requiresHumanReview:true};
}
function speechWav(chunks){
 const count=chunks.reduce((n,x)=>n+x.length,0);
 if(!count||count>24000*45)return null;
 const b=Buffer.alloc(44+count*2);
 b.write('RIFF');b.writeUInt32LE(36+count*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(count*2,40);
 let off=44;
 for(const chunk of chunks)for(const x of chunk){
  b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,x))*32767),off);off+=2;
 }
 return b;
}
module.exports={assessPlan,speechWav};

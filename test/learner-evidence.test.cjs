'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {summarize,validate,MARK}=require('../qa/learner-evidence.cjs');
const sha='d'.repeat(40);
const row=(options={})=>({slot:3,category:'core-rhythm',room:'concert-hall',variant:1,phase:'guide',input:'touch',device:'phone',browser:{family:'webkit',major:26},status:'complete',help:false,problem:'none',severity:'none',role:'software',...options});
const doc=(rows)=>({schema:MARK,commit:sha,rubric:'formative-v1',mode:'synthetic',attestation:'synthetic-test-only',observations:rows});
test('formative outcomes and missing outcomes never share a success denominator',()=>{
 const output=summarize(doc([
  row(),
  row({phase:'transfer',status:'audio-unavailable',help:null}),
  row({phase:'transfer',slot:2,status:'blocked',problem:'focus',severity:'blocker'}),
  row({phase:'transfer',slot:1,status:'incorrect',help:true,problem:'timing',severity:'high'}),
  row({phase:'transfer',slot:6,status:'interrupted',help:null}),
 ]),sha,'synthetic');
 a.deepEqual(output.counts,{complete:1,blocked:1,incorrect:1,'not-run':0,interrupted:1,'audio-unavailable':1});
 a.equal(output.byPhase['core-rhythm:transfer'].complete,0);
 a.deepEqual(output.seriousByRoomAndCode,{'concert-hall:focus:blocker':1,'concert-hall:timing:high':1});
 for(const field of ['classroomLearningGain','degreeCoverage','deviceQualification','releaseApproval'])a.equal(output[field],null);
 a.ok(!JSON.stringify(output).includes('"slot"'));
});
test('rejects wrong build, duplicates, unconsented role, identity fields, free text, false completed blockers',()=>{
 a.throws(()=>validate(doc([row()]),'a'.repeat(40)),/expected commit/);
 a.throws(()=>validate(doc([row(),row()]),sha),/duplicate/);
 a.throws(()=>validate(doc([row({role:'player'})]),sha),/separate/);
 a.throws(()=>validate(doc([row({name:'entirely fictional'})]),sha),/unexpected/);
 a.throws(()=>validate(doc([row({browser:{family:'webkit',major:26,serial:'fictional'}})]),sha),/unexpected/);
 a.throws(()=>validate(doc([row({problem:'free text'})]),sha),/invalid category/);
 a.throws(()=>validate(doc([row({problem:'focus',severity:'blocker'})]),sha),/blocker cannot/);
 a.throws(()=>validate(doc([row({status:'interrupted',help:false,problem:'learn',severity:'high'})]),sha),/missing outcome/);
});
test('human rows need explicit local mode and attestation, without granting effect claims',()=>{
 const local={...doc([row({role:'instructor'})]),mode:'local-opt-in',attestation:'consented-local-only'};
 a.throws(()=>validate(local,sha),/mode/);
 a.throws(()=>validate({...local,attestation:'synthetic-test-only'},sha,'local-opt-in'),/attestation/);
 a.equal(summarize(local,sha,'local-opt-in').classroomLearningGain,null);
 a.equal(summarize(doc([]),sha,'synthetic').releaseApproval,null);
});

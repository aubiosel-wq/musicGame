import test from 'node:test';
import assert from 'node:assert/strict';
import {BRIEFS,INSTRUMENTS,ROLE_IDS,copyPlan,concertToWritten,writtenToConcert,draftFor,eventsFor,gainAt,activeWindow,overlapWindow,inspectScore,pitchName,midiHertz} from '../src/orchestration-desk-model.js';

const validCases={
 guide:[
  [['clarinet',0,'legato','mf'],['viola',0,'staccato','p'],['bassoon',0,'tenuto','p']],
  [['viola',0,'tenuto','f'],['clarinet',0,'staccato','p'],['bassoon',0,'legato','p']]],
 transfer:[
  [['clarinet',0,'staccato','mf'],['viola',0,'legato','p'],['bassoon',0,'staccato','p']],
  [['viola',0,'staccato','f'],['horn',0,'tenuto','p'],['bassoon',0,'staccato','p']]]
};
function make(ticket,rows=validCases[ticket][0]){
 return Object.fromEntries(ROLE_IDS.map((r,i)=>{
  const [inst,oct,art,dyn]=rows[i],row={inst,oct,art,dyn};row.written=eventsFor(BRIEFS[ticket],r,row)[0].written;return [r,row];
 }));
}
const codes=r=>r.issues.map(i=>i.code);
test('modern clarinet and horn labels are inverse of their sounding transpositions; viola and bassoon are concert',()=>{
 assert.equal(writtenToConcert(72,'clarinet'),70);
 assert.equal(writtenToConcert(72,'horn'),65);
 assert.equal(concertToWritten(65,'horn'),72);
 assert.equal(concertToWritten(70,'clarinet'),72);
 for(const k of Object.keys(INSTRUMENTS))for(let pitch=34;pitch<92;pitch++)assert.equal(writtenToConcert(concertToWritten(pitch,k),k),pitch);
 assert.equal(pitchName(60),'C4');assert.equal(pitchName(70),'A♯4 / B♭4');assert.equal(midiHertz(69),440);
});
test('two orchestral allocations pass each of two materially changed briefs, without mutating the original',()=>{
 for(const [k,designs] of Object.entries(validCases)){
  assert.notEqual(designs[0][0][0],designs[1][0][0]);
  for(const rows of designs){
   const p=make(k,rows),r=inspectScore(BRIEFS[k],p);
   assert.ok(r.pass,JSON.stringify(r.issues));assert.ok(r.worstDb>=2.5);assert.notEqual(copyPlan(p).lead,p.lead);
  }
 }
 assert.notEqual(BRIEFS.guide.bpm,BRIEFS.transfer.bpm);
 assert.equal(BRIEFS.guide.roles.lead,'linked');assert.equal(BRIEFS.transfer.roles.lead,'pulse');
 assert.notDeepEqual(BRIEFS.guide.phrase.answer,BRIEFS.transfer.phrase.answer);
});
test('role-by-role register changes preserve musical shape, source durations and metric positions',()=>{
 const k='guide',role='lead',p=make(k)[role],a=eventsFor(BRIEFS[k],role,p),b=eventsFor(BRIEFS[k],role,{...p,oct:-1});
 for(let i=0;i<a.length;i++){
  assert.equal(a[i].pitch-b[i].pitch,12);assert.equal(a[i].written-b[i].written,12);
  assert.equal(a[i].beat,b[i].beat);assert.equal(a[i].len,b[i].len);
 }
 assert.equal(a[0].sound/b[0].sound,1);assert.equal(a[0].at,0);
 const fast=eventsFor(BRIEFS.transfer,role,make('transfer')[role]);
 assert.ok(fast[0].sound<a[0].sound/2);
});
test('one label error is independent of sounding range and one register error still shows its exact first beat',()=>{
 const p=make('guide'),orig=inspectScore(BRIEFS.guide,p);
 p.lead.written=eventsFor(BRIEFS.guide,'lead',p.lead)[0].pitch;
 const wrong=inspectScore(BRIEFS.guide,p);assert.deepEqual(codes(wrong),['written']);assert.equal(wrong.worstDb,orig.worstDb);
 p.floor.oct=-1;
 const range=inspectScore(BRIEFS.guide,p).issues.find(i=>i.code==='range');
 assert.equal(range.role,'floor');assert.equal(range.beat,0);
 const t=make('transfer');t.answer.oct=1;t.answer.written+=12;
 const tess=inspectScore(BRIEFS.transfer,t);assert.ok(codes(tess).includes('tessitura'));assert.ok(codes(tess).includes('lead-space'));
});
test('rejected examples distinguish workshop seat, timing, articulation, clarity, and instrument mute',()=>{
 const original=inspectScore(BRIEFS.guide,draftFor());
 for(const k of ['connected','separation','range','clarity','written','hold'])assert.ok(codes(original).includes(k),k);
 const p=make('guide');p.answer.inst=p.lead.inst;p.answer.art='pizzicato';
 const invalid=inspectScore(BRIEFS.guide,p);
 assert.ok(codes(invalid).includes('seat'));assert.ok(codes(invalid).includes('instrument-art'));assert.ok(invalid.parts.answer.every(e=>gainAt(e,e.at+e.rise)===0));
 const transfer=make('transfer');Object.assign(transfer.lead,{inst:'horn',art:'marcato'});
 assert.ok(codes(inspectScore(BRIEFS.transfer,transfer)).includes('attack'));
});
test('linear DAW envelope aligns onset, peak, gate, release, and analysis for actual app schedule',()=>{
 const [e]=eventsFor(BRIEFS.guide,'lead',make('guide').lead);
 assert.equal(gainAt(e,-.1),0);assert.equal(gainAt(e,e.at),0);assert.equal(gainAt(e,e.at+e.rise),e.peak);
 assert.ok(Math.abs(gainAt(e,e.at+e.sound)-e.peak*e.hold)<1e-8);
 assert.ok(gainAt(e,e.at+e.sound+e.release/2)>0);
 assert.equal(gainAt(e,e.at+e.sound+e.release+.001),0);
 const p=make('guide');p.answer.dyn='pp';assert.ok(codes(inspectScore(BRIEFS.guide,p)).includes('audibility'));
});

test('range interaction uses the exact audible overlap, not only equal onsets or sparse envelope samples',()=>{
 const [e]=eventsFor(BRIEFS.guide,'lead',make('guide').lead);
 const [on,end]=activeWindow(e);
 assert.ok(on>e.at);assert.ok(end<e.at+e.sound+e.release);
 assert.ok(Math.abs(gainAt(e,on)-.035)<1e-8&&Math.abs(gainAt(e,end)-.035)<1e-8);
 const thin={...e,at:end-on-.004};
 assert.ok(overlapWindow(e,thin)[1]-overlapWindow(e,thin)[0]<.005);
 assert.equal(overlapWindow(e,{...e,at:end+.03}),null);
});

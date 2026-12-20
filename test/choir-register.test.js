import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy as baseStudy,auditionPlan as basePlan} from '../src/choral-repertoire-model.js';
import {getStudy,emptyDraft,update,report,grade,auditionPlan} from '../src/choir-register-model.js';

const SIG={
 guide:{source:'a',voice:'upper',chosen:'a',inside:9,voiced:12,vals:{a:[[9,12,4,6],[9,11,5,6]],b:[[7,12,4,6],[9,11,5,6]]}},
 transfer:{source:'b',voice:'lower',chosen:'b',inside:6,voiced:9,vals:{a:[[6,8,4,5],[5,9,3,5]],b:[[6,8,4,5],[6,9,3,5]]}}
};
const VOICES=['upper','lower'], CARDS=['a','b'];
const set=(id,d,type,value)=>update(id,d,{type,value});
function draft(id,card,voice,inside,voiced){
 return Object.entries({card,voice,inside,voiced}).reduce((d,[k,v])=>set(id,d,k,v),emptyDraft(id));
}

test('signed register counts match independent half-open tick occupancy, excluding rests',()=>{
 for(const [id,info] of Object.entries(SIG)){
  const s=getStudy(id);
  for(const c of s.cards)for(const [i,voice] of VOICES.entries()){
   const r=report(id,c.id)[voice], notes=c[voice], b=s.bands[voice];
   const grid=Array.from({length:3*s.ticksPerBar},(_,t)=>notes.find(n=>n.atTick<=t&&t<n.endTick)?.midi);
   const sounding=grid.filter(n=>n!==undefined);
   const inside=sounding.filter(n=>b.minMidi<=n&&n<=b.maxMidi);
   assert.deepEqual([inside.length,sounding.length,r.inBandNotes,r.totalNotes],info.vals[c.id][i]);
   assert.deepEqual([r.insideTicks,r.voicedTicks],[inside.length,sounding.length]);
   assert.equal(r.coverageOK,3*inside.length>=2*sounding.length);
   assert.equal(r.rangeOK,true);
  }
 }
 assert.equal(report('transfer','b').lower.coverageOK,true);
 assert.equal(report('transfer','a').lower.coverageOK,false);
 assert.equal(report('guide','x'),null);
});
test('both candidates preserve limits, MIDI bag, band-hit note count and M323 timed structure',()=>{
 const project=note=>[note.atTick,note.endTick], pitches=notes=>notes.map(n=>n.midi).sort((a,b)=>a-b);
 for(const [id,{source,voice}] of Object.entries(SIG)){
  const s=getStudy(id),[a,b]=s.cards,original=baseStudy(id).cards.find(c=>c.id===source);
  for(const v of VOICES){
   assert.deepEqual(a[v],original[v]);assert.deepEqual(pitches(a[v]),pitches(b[v]));
   assert.deepEqual(a[v].map(project),b[v].map(project));
   assert.equal(report(id,'a')[v].inBandNotes,report(id,'b')[v].inBandNotes);
   assert.equal(a[v].filter((n,i)=>n.midi!==b[v][i].midi).length,v===voice?2:0);
  }
 }
});

test('only exact correct card, discriminating voice and written durations solve a case',()=>{
 let n=0;
 for(const [id,q] of Object.entries(SIG)){
  const max=3*getStudy(id).ticksPerBar;
  for(const c of CARDS)for(const v of VOICES)for(let a=0;a<=max;a++)for(let b=0;b<=max;b++){
   const actual=grade(id,draft(id,c,v,a,b));
   assert.equal(actual.complete,true);
   assert.equal(actual.hardRange,true);
   assert.equal(actual.passed,c===q.chosen&&v===q.voice&&a===q.inside&&b===q.voiced);
   n++;
  }
 }
 assert.equal(n,1076);
 const noteCount=grade('guide',draft('guide','a','upper',4,6));
 assert.equal(noteCount.coverage&&noteCount.witnessVoice,true);
 assert.equal(noteCount.counts||noteCount.passed,false);
 const restIncluded=grade('transfer',draft('transfer','b','upper',6,9));
 assert.equal(restIncluded.counts||restIncluded.witnessVoice,false);
});
test('partial, stale and malformed choices do not become valid records',()=>{
 const id='guide',d=draft(id,'a','upper',9,12);
 assert.equal(set(id,d,'card','a'),d);
 assert.deepEqual(set(id,d,'card','b'),{caseId:id,card:'b',voice:null,inside:null,voiced:null});
 assert.deepEqual(set(id,d,'voice','lower'),{caseId:id,card:'a',voice:'lower',inside:null,voiced:null});
 assert.equal(set(id,emptyDraft(id),'inside',1),null);
 assert.equal(set(id,d,'inside','9'),null);
 assert.equal(set(id,d,'inside',13),null);
 assert.equal(set('transfer',d,'inside',9),null);
 assert.equal(update(id,d,{type:'inside',get value(){throw Error('should not read');}}),null);
 assert.equal(grade(id,{...d}),null);
 assert.equal(grade(id,set(id,d,'voiced',null)).complete,false);
 assert.equal(grade(id,d).passed,true);
});

test('all 12 plans reuse exact M323 timeline/levels and change at most two chosen pitches',()=>{
 let n=0;
 for(const [id,q] of Object.entries(SIG))for(const card of CARDS)for(const scope of ['mix',...VOICES]){
  const original=basePlan(id,q.source,scope),p=auditionPlan(id,card,scope);
  assert.equal(p.durationMs,original.durationMs);
  assert.equal(p.events.length,original.events.length);
  const signature=({midi,hz,...e})=>e;
  assert.deepEqual(p.events.map(signature),original.events.map(signature));
  const changed=p.events.filter((e,i)=>e.midi!==original.events[i].midi);
  assert.equal(changed.length,card==='b'&&(scope==='mix'||scope===q.voice)?2:0);
  assert.ok(changed.every(e=>e.voice===q.voice&&e.hz===440*2**((e.midi-69)/12)));
  assert.ok(Object.isFrozen(p.events));
  n++;
 }
 assert.equal(n,12);
 assert.equal(auditionPlan('guide','a','invalid'),null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {AXES,STRINGS,CASES,getCase,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm}
 from '../src/shamisen-tuning-studio-model.js';

const complete={
 guide:{middle:'up-whole',upper:'home',probe:'two'},
 transfer:{middle:'home',upper:'down-whole',probe:'three'},
};
const expected={
 guide:{duration:1560,ref:[60,65,72],target:[60,67,72],windows:[[80,480],[560,960],[1040,1440]],lifts:[5,7,7,5],changed:1},
 transfer:{duration:1680,ref:[62,67,74],target:[62,67,72],windows:[[80,520],[600,1040],[1120,1560]],lifts:[5,7,5,5],changed:2},
};
const buffer=samples=>Buffer.from(samples.buffer,samples.byteOffset,samples.byteLength);
const band=(row,i,rate=48000)=>row.windows[i].map(ms=>Math.round(ms*rate/1000));
const power=x=>x.reduce((sum,v)=>sum+v*v,0);

test('shamisen orders low one, middle two, high three, with authored mobile starting notes only',()=>{
 assert.deepEqual(AXES,['middle','upper','probe']);
 assert.deepEqual(STRINGS,['one','two','three']);
 assert.deepEqual(CASES.map(c=>c.id),['guide','transfer']);
 const a=getCase('guide'),b=getCase('transfer');
 assert.equal(a.fixed.note,'C4');assert.equal(b.fixed.note,'D4');
 assert.match(a.referenceName,/本調子/);assert.match(b.referenceName,/本調子/);
 assert.match(a.targetName,/二上り/);assert.match(b.targetName,/三下り/);
 assert.equal(getCase('other'),null);
 for(const c of CASES){
  assert.ok(!Object.hasOwn(c,'solution'));
  assert.ok(Object.isFrozen(c.choices)&&Object.isFrozen(c.choices.probe));
  assert.deepEqual(c.choices.probe.map(x=>x.id),STRINGS);
 }
});

test('all 54 offered peg and probe drafts have exact independent outcomes, with one accepted per case',()=>{
 let combinations=0;
 for(const c of CASES){
  let count=0;
  for(const m of c.choices.middle)for(const u of c.choices.upper)for(const p of c.choices.probe){
   const draft={middle:m.id,upper:u.id,probe:p.id};
   const verdict=grade(c.id,draft);
   const wanted=Object.fromEntries(AXES.map(axis=>[axis,draft[axis]===complete[c.id][axis]]));
   assert.deepEqual(verdict.axes,wanted);
   assert.equal(verdict.ready,true);
   assert.equal(verdict.passed,Object.values(wanted).every(Boolean));
   combinations++;count+=Number(verdict.passed);
  }
  assert.equal(count,1);
 }
 assert.equal(combinations,54);
});

test('mistuning an otherwise unchanged peg and choosing an invariant string are separately rejected',()=>{
 const guides=[
  [{...complete.guide,middle:'up-half'},{middle:false,upper:true,probe:true}],
  [{...complete.guide,upper:'down-whole'},{middle:true,upper:false,probe:true}],
  [{...complete.guide,probe:'three'},{middle:true,upper:true,probe:false}],
 ];
 const transfers=[
  [{...complete.transfer,middle:'up-whole'},{middle:false,upper:true,probe:true}],
  [{...complete.transfer,upper:'down-half'},{middle:true,upper:false,probe:true}],
  [{...complete.transfer,probe:'two'},{middle:true,upper:true,probe:false}],
 ];
 for(const [id,foils] of [['guide',guides],['transfer',transfers]]){
  for(const [draft,axes] of foils){
   const result=grade(id,draft);assert.deepEqual(result.axes,axes);assert.equal(result.passed,false);
  }
  assert.match(grade(id,foils[2][0]).feedback.probe,/不能区分/);
 }
 assert.deepEqual(makePlan('guide',guides[0][0]).notes.map(x=>x.midi),[60,66,72]);
 assert.deepEqual(makePlan('transfer',transfers[1][0]).notes.map(x=>x.midi),[62,67,73]);
});

test('both reference and solved tuning use fixed corresponding slots and exact open strings',()=>{
 for(const [id,data] of Object.entries(expected)){
  const ref=makeReferencePlan(id),draft=makePlan(id,complete[id]);
  assert.equal(ref.durationMs,data.duration);assert.equal(draft.durationMs,data.duration);
  for(const [plan,midi] of [[ref,data.ref],[draft,data.target]]){
   assert.deepEqual(plan.notes.map(n=>n.midi),midi);
   assert.deepEqual(plan.events.map(n=>n.midi),midi);
   assert.deepEqual(plan.events.map(n=>[n.startMs,n.endMs]),data.windows);
   assert.deepEqual(plan.events.map(n=>n.string),STRINGS);
  }
  assert.deepEqual([...ref.intervals,...draft.intervals],data.lifts);
  assert.deepEqual(ref.notes[0],draft.notes[0]);
  assert.deepEqual(ref.notes.map((n,i)=>Number(n.midi!==draft.notes[i].midi)),STRINGS.map((_,i)=>Number(i===data.changed)));
 }
});

test('draft audio needs the two physical peg writes, not the separate evidence judgment',()=>{
 for(const [id,draft] of Object.entries(complete)){
  const pending={...draft,probe:null};
  assert.equal(grade(id,pending).ready,false);
  assert.deepEqual(makePlan(id,pending),makePlan(id,draft));
  assert.deepEqual(makePlan(id,{...draft,probe:'one'}),makePlan(id,draft));
  assert.equal(makePlan(id,{...draft,middle:null}),null);
  assert.equal(makePlan(id,{...draft,upper:null}),null);
 }
 for(const wrong of [null,[],emptyDraft(),{...complete.guide,extra:true},{...complete.guide,probe:'nope'},
  {...complete.guide,upper:1},{...complete.guide,middle:['up-whole']},{middle:'up-whole',upper:'home'}]){
  assert.equal(makePlan('guide',wrong),null);assert.equal(grade('guide',wrong).ready,false);
 }
 assert.equal(makePlan('off',complete.guide),null);
 assert.equal(makeReferencePlan('off'),null);
});

test('native-ready PCM has bit-identical unchanged strings and true single-string isolation across sample rates',()=>{
 for(const rate of [44100,48000,96000])for(const [id,data] of Object.entries(expected)){
  const ref=makeReferencePlan(id),candidate=makePlan(id,complete[id]);
  const x=renderPcm(ref,rate),y=renderPcm(candidate,rate);
  assert.equal(x.length,Math.round(data.duration*rate/1000));
  assert.equal(y.length,x.length);
  let next=0;
  for(let i=0;i<3;i++){
   const [lo,hi]=band(data,i,rate);
   assert.equal(power(x.subarray(next,lo)),0);assert.equal(power(y.subarray(next,lo)),0);
   assert.equal(x[lo],0);assert.equal(x[hi-1],0);assert.equal(y[lo],0);assert.equal(y[hi-1],0);
   assert.ok(power(x.subarray(lo,hi))>1);assert.ok(power(y.subarray(lo,hi))>1);
   assert.equal(buffer(x.subarray(lo,hi)).equals(buffer(y.subarray(lo,hi))),i!==data.changed);
   const solo=renderPcm(candidate,rate,STRINGS[i]);
   assert.deepEqual(solo.subarray(lo,hi),y.subarray(lo,hi));
   assert.equal(power(solo.subarray(0,lo))+power(solo.subarray(hi)),0);
   next=hi;
  }
  assert.equal(power(x.subarray(next))+power(y.subarray(next)),0);
  assert.ok(x.every(v=>Number.isFinite(v)&&Math.abs(v)<.36));
 }
});

test('the authored witness has the actual moved fundamentals, not only changed labels or amplitude',()=>{
 const rate=48000;
 function spectral(samples,lo,hi,midi){
  const angular=2*Math.PI*440*2**((midi-69)/12)/rate;
  let cosine=0,sine=0;
  for(let i=lo;i<hi;i++){
   cosine+=samples[i]*Math.cos(angular*(i-lo));sine+=samples[i]*Math.sin(angular*(i-lo));
  }
  return Math.hypot(cosine,sine);
 }
 for(const [id,data] of Object.entries(expected)){
  const index=data.changed;
  const [lo,hi]=band(data,index).map((edge,i)=>edge+(i===0?480:-480));
  const a=renderPcm(makeReferencePlan(id),rate),b=renderPcm(makePlan(id,complete[id]),rate);
  const m=data.ref[index],n=data.target[index];
  assert.ok(spectral(a,lo,hi,m)>10*spectral(a,lo,hi,n));
  assert.ok(spectral(b,lo,hi,n)>10*spectral(b,lo,hi,m));
 }
});

test('model plans and results are immutable and reject forged sound windows',()=>{
 const user={...complete.guide};
 const p=makePlan('guide',user),verdict=grade('guide',user);
 user.middle='home';
 assert.equal(p.events[1].midi,67);assert.equal(verdict.passed,true);
 assert.ok(Object.isFrozen(p.events[1])&&Object.isFrozen(verdict.axes));
 assert.throws(()=>{p.events[1].midi=66;},TypeError);
 assert.throws(()=>renderPcm({...p,events:p.events.map((e,i)=>i===1?{...e,midi:80}:e)}),TypeError);
 assert.throws(()=>renderPcm({...p,events:p.events.map((e,i)=>i===1?{...e,startMs:400}:e)}),TypeError);
 assert.throws(()=>renderPcm(p,200),RangeError);
 assert.throws(()=>renderPcm(p,48000,'four'),RangeError);
 assert.equal(renderPcm(null).length,0);
});

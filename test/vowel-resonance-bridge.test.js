import test from 'node:test';
import assert from 'node:assert/strict';
import {
 CASES,BANDS,LEVELS,TOLERANCE,publicMeta,newDraft,put,grade,numericEvidence,auditionPlan
} from '../src/vowel-resonance-bridge-model.js';

const trial={
 guide:{length:2.3,noteMS:[[150,950,50],[1250,2100,57]],f0:[146.8323839587038,220],
  anchor:[520,1180],target:[520,1680],axis:'f2',allow:40,variants:[[520,1640],[520,1680],[520,1720]],
  worst:[.00266256,0,.00240316],wrong:[620,1180],near:[520,1600],both:[480,1680],
  probe:[1490,1890],before:[.0010739535918464801,.0030945654429684237],after:[.13381143016760527,.16448014694981178],
  silent:[[0,7200],[45600,60000],[100800,110400]]},
 transfer:{length:3.2,noteMS:[[200,920,55],[1200,1910,62],[2200,2970,58]],f0:[195.99771799087463,293.6647679174076,233.08188075904496],
  anchor:[620,2060],target:[390,2060],axis:'f1',allow:20,variants:[[370,2060],[390,2060],[410,2060]],
  worst:[.01702995,0,.01272454],wrong:[620,1680],near:[350,2060],both:[390,2140],
  probe:[240,475],before:[.02933456121502882,.015150417367373577,.22486273723011357],
  after:[.7918058843676927,.8689342006645538,.5565966854220861],
  silent:[[0,9600],[44160,57600],[91680,105600],[142560,153600]]}
};
const tune=(c,set,axis=trial[c].axis)=>{
 let d=put(c,newDraft(c),{kind:'axis',axis});
 return set.reduce((d,hz,i)=>put(c,d,{kind:'band',band:i?'f2':'f1',hz}),d);
};
const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,`actual ${x}; wanted ${y}`);
const steady=(e)=>{const {amp,gain,...rest}=e;return rest;};
const foldPower=(amps)=>amps.reduce((s,n)=>s+n*n,0);
const q=(s)=>Math.round(s*48000);
const windowEnergy=(e,lo,hi)=>e.amp.reduce((sum,w,i)=>sum+(lo<=e.hz*i&&e.hz*i<=hi?w*w:0),0);

test('public metadata contains only frozen source score plus general control detents; blind profiles undisclosed',()=>{
 for(const [c,f] of Object.entries(trial)){
  const m=publicMeta(c);
  assert.equal(m,CASES[c]);assert.deepEqual(Object.keys(m).sort(),['bands','id','levels','notes','seconds','title']);
  assert.equal(m.seconds,f.length);assert.equal(m.bands,BANDS);assert.equal(m.levels,LEVELS);
  assert.ok(Object.isFrozen(m.notes[0])&&Object.isFrozen(m.bands[0].values));
  assert.deepEqual(m.notes.map(e=>[e.start*1000,e.end*1000,e.midi]),f.noteMS);
  assert.deepEqual(m.notes.map(e=>e.hz),f.f0);
  assert.ok(m.notes.every(n=>!('amp' in n)&&!('axis' in n)&&!('target' in n)));
  assert.deepEqual([newDraft(c).f1,newDraft(c).f2],f.anchor);
  assert.equal(newDraft(c).axis,null);
 }
 assert.notDeepEqual(CASES.guide.notes.map(e=>e.midi),CASES.transfer.notes.map(e=>e.midi));
});

for(const [c,f] of Object.entries(trial)){
 test(c+' satisfies three independently selectable exact/near spectra at the same rhythms',()=>{
  for(const [index,set] of f.variants.entries()){
   const take=tune(c,set),r=grade(c,take,{evidence:index%2?'numeric-comparison':'audio-comparison'});
   assert.equal(r.pass,true);assert.equal(r.hearingVerified,false);assert.equal(r.voiceVerified,false);
   assert.equal(r.performanceMeasured,false);
   assert.equal(Math.abs(set[f.axis==='f1'?0:1]-f.target[f.axis==='f1'?0:1])<=f.allow,true);
   assert.equal(Math.abs(set[f.axis==='f1'?1:0]-f.anchor[f.axis==='f1'?1:0]),0);
   close(Math.max(...r.rows.map(n=>n.difference)),f.worst[index],1e-8);
   assert.ok(r.rows.every(n=>n.spectralMatch));
  }
 });
 test(c+' unchanged anchor, single wrong-axis action, too-far candidate, and extra-axis action all fail',()=>{
  const anchor=grade(c,tune(c,f.anchor)),wrong=grade(c,tune(c,f.wrong,f.axis==='f1'?'f2':'f1'));
  assert.equal(anchor.checks.axis,true);assert.equal(anchor.checks.direction,false);assert.equal(anchor.pass,false);
  assert.equal(wrong.checks.axis,false);assert.equal(wrong.checks.untouched,false);assert.equal(wrong.checks.profile,false);assert.equal(wrong.pass,false);
  const near=grade(c,tune(c,f.near)),two=grade(c,tune(c,f.both));
  assert.equal(near.checks.placement,false);assert.equal(near.pass,false);
  assert.equal(two.checks.untouched,false);assert.equal(two.pass,false);
  assert.equal(grade(c,tune(c,f.target,f.axis==='f1'?'f2':'f1')).pass,false);
  assert.equal(grade(c,tune(c,f.target,null)).pass,false);
  const samePlan=auditionPlan(c,tune(c,f.target,f.axis==='f1'?'f2':'f1'),{mode:'draft'});
  assert.deepEqual(samePlan.events,auditionPlan(c,null,{mode:'reference'}).events);
 });
 test(c+' controlled A/B raises independently specified band energy without changing f0, timing, harmonics or level',()=>{
  const d=tune(c,f.target),anchor=auditionPlan(c,d,{mode:'anchor'}),ref=auditionPlan(c,d,{mode:'reference'});
  const render=auditionPlan(c,d,{mode:'draft'}),numeric=numericEvidence(c);
  assert.equal(anchor.seconds,ref.seconds);assert.equal(ref.seconds,f.length);
  assert.deepEqual(render.events,ref.events);
  assert.deepEqual(anchor.events.map(steady),ref.events.map(steady));assert.deepEqual(ref.events.map(e=>e.hz),f.f0);
  assert.deepEqual([numeric.anchor.f1,numeric.anchor.f2],f.anchor);assert.deepEqual([numeric.target.f1,numeric.target.f2],f.target);
  assert.equal(numeric.axis,f.axis);assert.equal(numeric.allowHz,f.allow);assert.deepEqual(numeric.band,f.probe);
  assert.equal(numeric.hearingVerified,false);assert.equal(numeric.evidence,'numeric-comparison');
  for(const [i,e]of ref.events.entries()){
   assert.equal(e.amp.length,anchor.events[i].amp.length);
   assert.ok(e.amp[1]>0&&anchor.events[i].amp[1]>0);
   assert.notDeepEqual(e.amp,anchor.events[i].amp);
   assert.deepEqual([q(e.start),q(e.end),e.midi],f.noteMS[i].map((v,j)=>j<2?v*48:v));
   close(windowEnergy(anchor.events[i],...f.probe),f.before[i]);
   close(windowEnergy(e,...f.probe),f.after[i]);assert.ok(f.after[i]-f.before[i]>.13);
   close(numeric.rows[i].beforePower,f.before[i]);close(numeric.rows[i].afterPower,f.after[i]);
   for(const event of [anchor.events[i],e]){
    close(foldPower(event.amp),1);close(Math.sqrt(foldPower(event.amp)/2)*event.gain,ref.targetRms);
   }
  }
  for(const clip of [anchor,ref,render])for(const [a,b]of f.silent)
   assert.ok(clip.events.every(e=>q(e.end)<=a||q(e.start)>=b));
 });
}

test('independent full-period synthesis retains pitched period and identical controlled electrical RMS',()=>{
 for(const c of ['guide','transfer']){
  const source=auditionPlan(c,null,{mode:'anchor',level:'clear'}),ref=auditionPlan(c,null,{mode:'reference',level:'clear'});
  const sample=(e,phase)=>e.gain*e.amp.reduce((x,a,n)=>x+a*Math.sin(2*Math.PI*phase*n),0);
  for(const [i,a]of source.events.entries()){
   const b=ref.events[i];let base=0,target=0,diff=0,N=2048;
   for(let j=0;j<N;j++){
    const x=sample(a,j/N),y=sample(b,j/N);
    close(sample(a,j/N+1),x);close(sample(b,j/N+1),y);
    base+=x*x;target+=y*y;diff+=(x-y)**2;
   }
   close(Math.sqrt(base/N),.060);close(Math.sqrt(target/N),.060);
   assert.ok(Math.sqrt(diff/N)>.025);
  }
 }
});

test('common monitor gain scales both versions, by itself cannot create course evidence',()=>{
 for(const [c,f]of Object.entries(trial)){
  const d=tune(c,f.anchor);
  for(const id of ['anchor','draft','reference']){
   const lo=auditionPlan(c,d,{mode:id,level:'soft'}),hi=auditionPlan(c,d,{mode:id,level:'clear'});
   close(hi.targetRms/lo.targetRms,2.4);
   for(const [i,e] of hi.events.entries()){
    close(e.gain/lo.events[i].gain,2.4);
    assert.deepEqual(e.amp,lo.events[i].amp);assert.deepEqual(steady(e),steady(lo.events[i]));
   }
  }
  assert.equal(grade(c,d).pass,false);
 }
});

test('every allowed draft and maximum common level stays below the signed conservative design peak',()=>{
 let maximum=0;
 for(const c of ['guide','transfer'])for(const a of BANDS[0].values)for(const b of BANDS[1].values){
  const p=auditionPlan(c,tune(c,[a,b]),{mode:'draft',level:'clear'});
  for(const e of p.events){
   assert.equal(e.amp[0],0);assert.ok(e.amp.every(w=>Number.isFinite(w)&&w>=0));
   assert.ok((e.amp.length-1)*e.hz<=4800+1e-9);
   maximum=Math.max(maximum,e.gain*e.amp.reduce((s,x)=>s+Math.abs(x),0));
  }
 }
 assert.ok(maximum>.18&&maximum<.32,maximum);
});

test('extra frequencies, amplitude claims, booleans and copied choices cannot retune a real note or buy credit',()=>{
 const c='transfer', f=trial[c], good=tune(c,f.target);
 const invalid=put(c,good,{kind:'band',band:'f1',hz:390.01,sourceHz:400,f0:440,amplitude:5,pass:true});
 assert.deepEqual(invalid,good);
 const claimed={...tune(c,f.wrong),frequency:440,amp:[1],verified:true,pass:true};
 assert.equal(grade(c,claimed).pass,false);
 assert.deepEqual(auditionPlan(c,claimed,{mode:'draft'}).events.map(e=>e.hz),f.f0);
 const external={...good,f2:9999};
 assert.equal(grade(c,external).checks.integrity,false);
 assert.equal(auditionPlan(c,external,{mode:'draft'}).events.length,0);
 assert.equal(grade(c,tune('guide',trial.guide.target)).pass,false);
 assert.throws(()=>auditionPlan(c,good,{level:'loudness-normalized'}),TypeError);
 assert.throws(()=>grade(c,good,{evidence:'verified-human'}),TypeError);
 assert.equal(TOLERANCE,.02);
});

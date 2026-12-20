import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,graphView,grade,auditionPlan} from '../src/nested-voice-links-model.js';

const signed={
 guide:{meter:'4/4',tickMs:240,dir:'fall',parent:['u0','u2','u6'],
  source:{
   upper:[[0,3,69],[3,8,67],[8,10,65],[10,11,67],[11,12,65],[12,16,64],[16,22,62]],
   bass:[[0,2,50],[2,3,50],[3,5,52],[5,8,50],[8,11,50],[11,13,53],[13,16,50],[16,22,50]],
  },
  upper:[['first','u0','u1','u2'],['second','u2','u5','u6']],
  bass:[['first','b0','b2','b3'],['first','b1','b2','b3']],
  shiftedUpper:['first','u0','u3','u2'],looseUpper:['second','u4','u5','u6'],copyBass:['second','b4','b5','b6'],
 },
 transfer:{meter:'3/4',tickMs:270,dir:'rise',parent:['u0','u3','u7'],
  source:{
   upper:[[1,4,57],[4,7,59],[7,9,59],[9,12,61],[12,13,59],[13,15,61],[15,18,62],[18,22,64]],
   bass:[[0,3,45],[3,5,42],[5,9,45],[9,13,45],[13,16,44],[16,18,45],[18,22,45]],
  },
  upper:[['first','u0','u1','u3'],['first','u0','u2','u3'],['second','u3','u6','u7']],
  bass:[['second','b3','b4','b5']],
  shiftedUpper:['first','u0','u4','u3'],looseUpper:['second','u5','u6','u7'],copyBass:['first','b0','b1','b2'],
 },
};
const write=(id,d,action)=>update(id,d,action);
function setParent(id,pins,dir){
 let d=emptyDraft(id);
 pins.forEach((value,index)=>{d=write(id,d,{type:'parent',index,value});});
 return write(id,d,{type:'direction',value:dir});
}
function setLink(id,d,lane,[branch,...pins]){
 d=write(id,d,{type:'branch',lane,value:branch});
 pins.forEach((value,index)=>{d=write(id,d,{type:'pin',lane,index,value});});
 return d;
}
const fit=(id,g,upper=g.upper[0],bass=g.bass[0])=>
 setLink(id,setLink(id,setParent(id,g.parent,g.dir),'upper',upper),'bass',bass);
const midiAt=(id,voice,rows)=>rows.map(([,a,b,c])=>[a,b,c].map(pin=>getStudy(id).score[voice].find(e=>e.id===pin).midi));
const identities=rows=>rows.map(n=>n?.id??null);
const roster=rows=>rows.map(n=>[n.atTick,n.endTick,n.midi]);

test('all original outer-voice scores, attacks, audition gates, and fixed clocks are literal across both registers',()=>{
 for(const [id,truth] of Object.entries(signed)){
  const s=getStudy(id),p=auditionPlan(id);
  assert.deepEqual([s.meter,s.tickMs,s.ticks,s.durationMs],[truth.meter,truth.tickMs,24,24*truth.tickMs]);
  assert.equal(p.events.length,15);
  assert.equal(p.scope,'all');
  assert.deepEqual(Object.keys(p).sort(),['durationMs','events','id','scope','tickMs']);
  const d=fit(id,truth);
  for(const voice of ['upper','bass']){
   const plan=auditionPlan(id,d,voice);
   assert.deepEqual(roster(plan.events),truth.source[voice]);
   assert.equal(plan.durationMs,s.durationMs);
   assert.deepEqual(plan.events,p.events.filter(x=>x.voice===voice));
   assert.deepEqual(plan.events.map(e=>e.id),truth.source[voice].map((_,i)=>(voice==='upper'?'u':'b')+i));
   const expected=voice==='upper'?['triangle',.11,7,17]:['sine',.11,6,22];
   for(const e of plan.events){
    assert.deepEqual([e.wave,e.gain,e.attackMs,e.releaseMs],expected);
    assert.deepEqual([e.startMs,e.endMs,e.durationMs],
     [e.atTick*truth.tickMs,e.endTick*truth.tickMs,(e.endTick-e.atTick)*truth.tickMs]);
    assert.ok(Math.abs(e.hz-440*2**((e.midi-69)/12))<1e-10);
    assert.ok(Object.isFrozen(e));
   }
  }
  assert.equal(auditionPlan(id,d),p);
 }
 assert.deepEqual(roster(auditionPlan('transfer',null,'upper').events).slice(1,3),[[4,7,59],[7,9,59]],
  'two same-pitch attacks must stay distinct');
});

test('enumerated local graphs accept multiple paths, not a guessed pitch set or single click order',()=>{
 let inspected=0;
 for(const [id,s] of Object.entries(signed)){
  const g=getStudy(id);
  const d0=setParent(id,s.parent,s.dir);
  for(const voice of ['upper','bass']){
   const fields=g.score[voice].map(n=>n.id),accepted=[];
   for(const branch of ['first','second'])for(const a of fields)for(const b of fields)for(const c of fields){
    const d=setLink(id,d0,voice,[branch,a,b,c]);
    const item=grade(id,d).links[voice];
    assert.equal(grade(id,d).complete,false);
    inspected++;
    if(item.passed)accepted.push([branch,a,b,c]);
   }
   assert.deepEqual(accepted,s[voice]);
  }
  const legal=[];
  for(const a of s.upper)for(const b of s.bass){
   const d=fit(id,s,a,b);
   const result=grade(id,d);
   assert.equal(result.complete,true);
   assert.ok(result.passed);
   legal.push(d);
  }
  assert.equal(legal.length,id==='guide'?4:3);
 }
 assert.equal(inspected,3420);
});

test('same pitches with a different actual attack or wrong branch cannot masquerade as the same analysis',()=>{
 for(const [id,o] of Object.entries(signed)){
  const d=fit(id,o),p=auditionPlan(id,d);
  const moved=setLink(id,d,'upper',o.shiftedUpper),changed=grade(id,moved).links.upper;
  assert.deepEqual(midiAt(id,'upper',[o.upper[0]]),midiAt(id,'upper',[o.shiftedUpper]));
  assert.equal(changed.motion,true);
  assert.equal(changed.voice,true);
  assert.equal(changed.chronology,false);
  assert.equal(changed.membership,false);
  assert.equal(auditionPlan(id,moved),p);
  const loose=setLink(id,d,'upper',o.looseUpper);
  assert.deepEqual(midiAt(id,'upper',[o.upper.at(-1)]),midiAt(id,'upper',[o.looseUpper]));
  assert.deepEqual(grade(id,loose).links.upper,{voice:true,chronology:true,membership:false,motion:true,passed:false});
  assert.equal(auditionPlan(id,loose),p);
  const wrong=write(id,d,{type:'branch',lane:'bass',value:o.bass[0][0]==='first'?'second':'first'});
  const report=grade(id,wrong);
  assert.deepEqual(report.links.bass,{voice:true,chronology:true,membership:false,motion:true,passed:false});
  assert.equal(report.links.upper.passed,true);
  assert.equal(report.parent.passed,true);
  assert.equal(report.passed,false);
  assert.deepEqual(identities(graphView(id,wrong).links.bass.pins),identities(graphView(id,d).links.bass.pins));
  assert.equal(auditionPlan(id,wrong),p);
 }
});

test('same closed bass span via a chordal third is not a neighbor; held-out pickup also changes onset membership',()=>{
 for(const [id,o] of Object.entries(signed)){
  const d=fit(id,o),foil=setLink(id,d,'bass',o.copyBass);
  assert.deepEqual(grade(id,foil).links.bass,
   {voice:true,chronology:true,membership:id==='guide',motion:false,passed:false});
  assert.equal(grade(id,foil).links.upper.passed,true);
  assert.equal(grade(id,foil).parent.passed,true);
  const [left,,right]=graphView(id,foil).links.bass.pins;
  assert.equal(left.midi,right.midi);
  assert.equal(auditionPlan(id,foil),auditionPlan(id,d));
 }
});

test('voice ownership, duplicate original reference, direction and harmonic support are independent',()=>{
 const id='guide',s=signed.guide,d=fit(id,s),p=auditionPlan(id,d);
 const foreign=write(id,d,{type:'pin',lane:'bass',index:1,value:'u1'});
 const literal=graphView(id,foreign).links.bass.pins[1];
 assert.equal(literal,getStudy(id).score.upper[1]);
 assert.equal(literal.voice,'upper');
 assert.deepEqual(grade(id,foreign).links.bass,
  {voice:false,chronology:true,membership:true,motion:false,passed:false});
 assert.equal(auditionPlan(id,foreign),p);
 assert.deepEqual(playedAt(auditionPlan(id,foreign,'bass').events,3),[['b2','bass',52]]);
 assert.deepEqual(playedAt(auditionPlan(id,foreign,'upper').events,3),[['u1','upper',67]]);
 const duplicate=write(id,d,{type:'pin',lane:'upper',index:1,value:'u0'});
 assert.equal(grade(id,duplicate).links.upper.chronology,false);
 assert.equal(grade(id,duplicate).links.upper.membership,true);
 assert.equal(auditionPlan(id,duplicate).events.filter(n=>n.id==='u0').length,1);
 const wrongDir=write(id,d,{type:'direction',value:'rise'});
 assert.deepEqual(grade(id,wrongDir).parent,
  {voice:true,chronology:true,windows:true,outline:true,direction:false,support:true,passed:false});
 const badParent=setParent(id,[...s.parent].reverse(),s.dir);
 assert.deepEqual([...identities(graphView(id,badParent).parent.pins)].sort(),[...s.parent].sort());
 assert.equal(grade(id,badParent).parent.chronology,false);
 assert.equal(auditionPlan(id,badParent),p);
 const unsupported=write(id,d,{type:'parent',index:1,value:'u1'});
 assert.equal(grade(id,unsupported).parent.support,false);
 assert.equal(grade(id,unsupported).parent.direction,true);
 assert.equal(auditionPlan(id,unsupported),p);
});
const playedAt=(events,tick)=>events.filter(e=>e.atTick===tick).map(n=>[n.id,n.voice,n.midi]);

test('scope, case identity and pending drafts fail closed without fabricated events or hidden solved graph',()=>{
 const id='guide',d=emptyDraft(id),p=getStudy(id);
 assert.equal(getStudy('__proto__'),null);
 assert.equal(emptyDraft('invalid'),null);
 assert.equal(grade('transfer',d),null);
 assert.equal(graphView('transfer',d),null);
 assert.deepEqual(identities(graphView(id,d).parent.pins),[null,null,null]);
 assert.deepEqual(identities(graphView(id,d).links.upper.pins),[null,null,null]);
 assert.equal(grade(id,d).complete,false);
 assert.equal(grade(id,d).passed,false);
 assert.equal(auditionPlan(id,d),auditionPlan(id));
 assert.equal(auditionPlan(id,{...d}),null);
 assert.equal(auditionPlan(id,d,'graph'),null);
 assert.equal(auditionPlan(id,d,'__proto__'),null);
 for(const patch of [{type:'parent',index:3,value:'u0'},
  {type:'parent',index:'0',value:'u0'},{type:'direction',value:'down'},
  {type:'pin',lane:'inner',index:0,value:'u0'},{type:'pin',lane:'upper',index:0,value:'u77'},
  {type:'pin',lane:'upper',index:0,value:'u0',href:'elsewhere'},
  {type:'branch',lane:'upper',value:'outside'}]){
  assert.equal(update(id,d,patch),null);
 }
 assert.equal(write(id,d,{type:'parent',index:0,value:null}),d);
 assert.ok(Object.isFrozen(p.score.upper));
 assert.ok(Object.isFrozen(graphView(id,fit(id,signed.guide)).links.bass.pins));
});

test('a later equal-pitch anchor can meet the same window and fail only its sounding bass',()=>{
 for(const [id,foil] of [['guide','u4'],['transfer','u5']]){
  const o=signed[id],d=fit(id,o);
  const wrong=write(id,d,{type:'parent',index:1,value:foil});
  assert.equal(...[foil,o.parent[1]].map(pin=>getStudy(id).score.upper.find(e=>e.id===pin).midi));
  assert.deepEqual(grade(id,wrong).parent,
   {voice:true,chronology:true,windows:true,outline:true,direction:true,support:false,passed:false});
  assert.equal(auditionPlan(id,wrong),auditionPlan(id,d));
 }
});

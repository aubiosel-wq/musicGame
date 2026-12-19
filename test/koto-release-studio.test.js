import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,update} from '../src/koto-release-studio-model.js';

const specs={
 guide:{string:6,ref:5,open:63,raised:64,cents:100,meter:'2/4',tick:135,pluck:4,off:12,refOn:14,refOff:19,scene:21,a:[1,3],b:[6,9],counts:[6,10],mute:10},
 transfer:{string:9,ref:10,open:70,raised:72,cents:200,meter:'3/4',tick:150,pluck:5,off:15,refOn:17,refOff:23,scene:24,a:[2,4],b:[7,11],counts:[10,21],mute:13},
};
const frequency=m=>440*Math.pow(2,(m-69)/12);
const close=(got,want)=>assert.ok(Math.abs(got-want)<1e-8,got+' != '+want);
const main=p=>p.events.filter(e=>e.voice==='main');
const reference=p=>p.events.find(e=>e.voice==='reference');
const signed=e=>[e.string,e.midi,e.startTick,e.endTick,e.atMs,e.durationMs];
const coordinates=e=>e.knots.map(({atMs,cents})=>[atMs,cents]);
function edit(id,draft,take,fields){
 for(const [kind,value] of Object.entries(fields))draft=update(id,draft,{kind,take,value});
 return draft;
}
function pair(id,choices={}){
 const q=specs[id];
 return ['a','b'].reduce((d,t)=>edit(id,d,t,{string:q.string,start:q[t][0],reach:q[t][1],...choices[t]}),emptyDraft(id));
}
const detail=(id,draft,take)=>grade(id,draft).takes.find(t=>t.id===take);

test('original clocks, named open string and independent purpose-tuned reference are immutable',()=>{
 for(const [id,q] of Object.entries(specs)){
  const s=getStudy(id),fixed=auditionPlan(id,'fixed');
  assert.equal(s.strings.length,13);
  assert.deepEqual(s.strings.map(x=>x.id),Array.from({length:13},(_,i)=>i+1));
  assert.deepEqual(s.strings.filter(x=>x.referenceTuned).map(x=>[x.id,x.midi]),[[q.ref,q.open]]);
  assert.deepEqual([s.meter,s.tickMs,s.totalTicks,s.durationMs],[q.meter,q.tick,q.scene,q.tick*q.scene]);
  assert.deepEqual(signed(main(fixed)[0]),[q.string,q.open,q.pluck,q.off,q.pluck*q.tick,(q.off-q.pluck)*q.tick]);
  assert.deepEqual(signed(reference(fixed)),[q.ref,q.open,q.refOn,q.refOff,q.refOn*q.tick,(q.refOff-q.refOn)*q.tick]);
  assert.deepEqual(coordinates(main(fixed)[0]),[[q.pluck*q.tick,q.cents],[q.off*q.tick,q.cents]]);
  assert.deepEqual(coordinates(reference(fixed)),[[q.refOn*q.tick,0],[q.refOff*q.tick,0]]);
  assert.deepEqual([s.initial.string,s.initial.midi,s.initial.cents,s.target.midi,s.target.cents],[q.string,q.raised,q.cents,q.open,0]);
  close(s.initial.hz,frequency(q.raised));close(s.target.hz,frequency(q.open));assert.equal(s.physicalTechniqueAssessed,false);
 }
});

test('accepted A starts open, B starts raised and falls once to same reference without changing attack or end',()=>{
 for(const [id,q] of Object.entries(specs)){
  const d=pair(id),a=auditionPlan(id,'a',d),b=auditionPlan(id,'b',d);
  assert.equal(grade(id,d).pass,true);
  assert.equal(main(a).length,1);assert.equal(main(b).length,1);
  assert.deepEqual(coordinates(main(a)[0]),[[q.pluck*q.tick,0],[q.off*q.tick,0]]);
  assert.deepEqual(coordinates(main(b)[0]),[[q.pluck*q.tick,q.cents],[q.b[0]*q.tick,q.cents],[q.b[1]*q.tick,0],[q.off*q.tick,0]]);
  assert.equal(main(b)[0].id,'pluck');
  assert.deepEqual(signed(main(a)[0]),signed(main(b)[0]));
  assert.deepEqual(reference(a),reference(b));
  close(main(a)[0].knots[0].hz,frequency(q.open));close(main(b)[0].knots[0].hz,frequency(q.raised));
  close(main(b)[0].knots.at(-1).hz,reference(b).knots[0].hz);
  close(Math.sqrt(main(b)[0].knots[1].hz*main(b)[0].knots[2].hz),frequency(q.open+q.cents/200));
  assert.ok(main(b)[0].knots.every((k,i,ks)=>i===0||k.atMs>ks[i-1].atMs&&k.hz<=ks[i-1].hz&&k.cents<=ks[i-1].cents));
 }
});

test('all signed legal choices are allowed, 6/10 guide and 10/21 transfer before/after windows',()=>{
 for(const [id,q] of Object.entries(specs)){
  const count={a:0,b:0};
  for(const take of ['a','b'])for(let start=0;start<q.off;start++)for(let reach=0;reach<q.off;reach++){
   const acceptable=start<reach&&(take==='a'?reach<q.pluck:start>=q.pluck+1&&reach>=start+2&&reach<=q.off-2);
   const result=detail(id,pair(id,{[take]:{start,reach}}),take);
   assert.equal(result.pass,acceptable,JSON.stringify({id,take,start,reach}));
   count[take]+=Number(result.pass);
  }
  assert.deepEqual([count.a,count.b],q.counts);
 }
});

test('the before and after gates are independent of identical/plausible sounding endpoints',()=>{
 for(const [id,q] of Object.entries(specs)){
  const baseline=pair(id),sameA=pair(id,{a:{reach:q.pluck}}),sameB=pair(id,{b:{start:q.pluck}});
  assert.deepEqual(main(auditionPlan(id,'a',sameA)),main(auditionPlan(id,'a',baseline)));
  for(const [take,d] of [['a',sameA],['b',sameB]]){
   const g=detail(id,d,take);
   assert.equal(g.durationPass,true);assert.equal(g.attackPass,true);
   assert.equal(g.contourPass,true);assert.equal(g.targetPass,true);
   assert.equal(g.timingPass,false);assert.equal(g.pass,false);
  }
 }
});

test('trying the wrong string including reference preserves the raised speaking string and later independent reference',()=>{
 for(const [id,q] of Object.entries(specs)){
  const d=pair(id,{a:{string:q.ref},b:{string:q.string-2}}),fixed=auditionPlan(id,'fixed');
  for(const take of ['a','b']){
   const p=auditionPlan(id,take,d),g=detail(id,d,take);
   assert.equal(p.release.affectsMain,false);
   assert.deepEqual(p.events,fixed.events);
   assert.equal(g.stringPass,false);assert.equal(g.orderedPass,true);
   assert.equal(g.durationPass,true);assert.equal(g.targetPass,false);
   assert.equal(g.endCents,q.cents);assert.equal(g.pass,false);
  }
 }
});

test('a damp after reaching base changes only actual ringing end, not preset attack/reference; exact equal pitch still fails',()=>{
 for(const [id,q] of Object.entries(specs)){
  const d=pair(id,{b:{mute:q.mute}}),b=auditionPlan(id,'b',d),baseline=auditionPlan(id,'b',pair(id)),g=detail(id,d,'b');
  assert.equal(main(b).length,1);
  assert.equal(main(b)[0].atMs,main(baseline)[0].atMs);
  assert.equal(main(b)[0].endTick,q.mute);
  assert.equal(main(b)[0].durationMs,(q.mute-q.pluck)*q.tick);
  assert.deepEqual(reference(b),reference(baseline));
  assert.equal(b.durationMs,baseline.durationMs);
  assert.equal(g.timingPass,true);assert.equal(g.contourPass,true);assert.equal(g.targetPass,true);
  assert.equal(g.durationPass,false);assert.equal(g.attackPass,true);
  assert.equal(g.actualEndMs,q.mute*q.tick);assert.equal(g.pass,false);
  const curtailed=pair(id,{b:{mute:q.b[0]+1}}),h=detail(id,curtailed,'b');
  assert.equal(h.targetPass,false);
  close(h.endCents,q.cents*(q.b[1]-q.b[0]-1)/(q.b[1]-q.b[0]));
 }
});

test('reversed timing creates no descending action; too-short ramp/hold do not replace valid timing',()=>{
 for(const [id,q] of Object.entries(specs)){
  const reverse=pair(id,{b:{start:q.pluck+3,reach:q.pluck+2}}),g=detail(id,reverse,'b');
  assert.equal(auditionPlan(id,'b',reverse).release,null);assert.equal(g.orderedPass,false);
  assert.deepEqual(auditionPlan(id,'b',reverse).events,auditionPlan(id,'fixed').events);
  for(const b of [{start:q.pluck+1,reach:q.pluck+2},{start:q.pluck+1,reach:q.off-1}]){
   const h=detail(id,pair(id,{b}),'b');
   assert.equal(h.orderedPass,true);assert.equal(h.contourPass,true);assert.equal(h.targetPass,true);
   assert.equal(h.timingPass,false);assert.equal(h.pass,false);
  }
 }
});

test('invalid edits, incomplete drafts and unrelated rooms cannot synthesize an automatic release',()=>{
 const blank=emptyDraft('guide'),bad=edit('guide',blank,'b',{string:'6',start:-1,reach:12,mute:4});
 assert.deepEqual(bad,blank);assert.equal(grade('guide',bad).complete,false);
 assert.deepEqual(auditionPlan('guide','b',bad).events,auditionPlan('guide','fixed').events);
 assert.deepEqual(auditionPlan('guide','a',pair('transfer')).events,auditionPlan('guide','fixed').events);
 assert.equal(grade('unrelated',null),null);assert.equal(getStudy('unrelated'),null);
 assert.equal(update('unrelated',null,null),null);assert.equal(auditionPlan('guide','unrelated'),null);
 const cleared=edit('guide',pair('guide'),'a',{start:null});
 assert.equal(grade('guide',cleared).pass,false);
 assert.equal(auditionPlan('guide','a',cleared).release,null);
});

test('model copies all returned state, keeps separate mute and release; nothing touches fixed or prior draft',()=>{
 const info=getStudy('guide'),working=getStudy('guide');
 working.strings[0].midi=1;working.initial.cents=0;working.rubric.minReleaseTicks=0;working.releaseSlots.push(55);
 assert.deepEqual(getStudy('guide'),info);
 const d=pair('guide'),before=structuredClone(d),muted=edit('guide',d,'b',{mute:10});
 assert.deepEqual(d,before);assert.notDeepEqual(d,muted);
 assert.deepEqual(auditionPlan('guide','fixed',muted),auditionPlan('guide','fixed'));
 const plan=auditionPlan('guide','b',d),copy=structuredClone(plan);
 plan.initial.midi=1;plan.release.reachTick=0;plan.events[0].knots[0].hz=0;
 assert.deepEqual(auditionPlan('guide','b',d),copy);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,update} from '../src/koto-press-studio-model.js';

const specs={
 guide:{string:5,ref:6,open:62,target:63,cents:100,meter:'4/4',tick:125,pluck:4,off:12,refOn:14,refOff:19,scene:20,a:[1,3],b:[5,8],counts:[6,10]},
 transfer:{string:7,ref:8,open:67,target:69,cents:200,meter:'3/4',tick:145,pluck:3,off:13,refOn:15,refOff:21,scene:22,a:[1,2],b:[4,7],counts:[3,21]},
};
const frequency=m=>440*Math.pow(2,(m-69)/12);
const main=p=>p.events.filter(e=>e.voice==='main');
const reference=p=>p.events.find(e=>e.voice==='reference');
const signed=e=>[e.string,e.midi,e.startTick,e.endTick,e.atMs,e.durationMs];
const coordinates=e=>e.knots.map(({atMs,cents})=>[atMs,cents]);
function edit(id,draft,take,fields){
 for(const [kind,value] of Object.entries(fields))draft=update(id,draft,{kind,take,value});
 return draft;
}
function pair(id,choices={}){
 const s=specs[id],fields={string:s.string,cents:s.cents};
 return ['a','b'].reduce((d,t)=>edit(id,d,t,{...fields,start:s[t][0],reach:s[t][1],...choices[t]}),emptyDraft(id));
}
const detail=(id,draft,take)=>grade(id,draft).takes.find(t=>t.id===take);
const close=(got,want)=>assert.ok(Math.abs(got-want)<1e-8,got+' != '+want);

test('original clocks, strings and unchanged source references match the signed public guide and held-out',()=>{
 for(const [id,q] of Object.entries(specs)){
  const s=getStudy(id),fixed=auditionPlan(id,'fixed');
  assert.equal(s.strings.length,13);
  assert.deepEqual(s.strings.map(x=>x.id),Array.from({length:13},(_,i)=>i+1));
  assert.deepEqual([s.meter,s.tickMs,s.totalTicks,s.durationMs],[q.meter,q.tick,q.scene,q.tick*q.scene]);
  assert.deepEqual(signed(main(fixed)[0]),[q.string,q.open,q.pluck,q.off,q.pluck*q.tick,(q.off-q.pluck)*q.tick]);
  assert.deepEqual(signed(reference(fixed)),[q.ref,q.target,q.refOn,q.refOff,q.refOn*q.tick,(q.refOff-q.refOn)*q.tick]);
  assert.deepEqual(coordinates(main(fixed)[0]),[[q.pluck*q.tick,0],[q.off*q.tick,0]]);
  assert.deepEqual(coordinates(reference(fixed)),[[q.refOn*q.tick,0],[q.refOff*q.tick,0]]);
  assert.equal(s.target.cents,q.cents);
  close(s.target.hz,frequency(q.target));
  assert.equal(s.physicalTechniqueAssessed,false);
 }
});

test('each accepted A and B reaches target/ref while only B starts from open pitch and bends within one attack',()=>{
 for(const [id,q] of Object.entries(specs)){
  const d=pair(id),a=auditionPlan(id,'a',d),b=auditionPlan(id,'b',d);
  assert.equal(grade(id,d).pass,true);
  assert.equal(main(a).length,1);assert.equal(main(b).length,1);
  assert.deepEqual(coordinates(main(a)[0]),[[q.pluck*q.tick,q.cents],[q.off*q.tick,q.cents]]);
  assert.deepEqual(coordinates(main(b)[0]),[[q.pluck*q.tick,0],[q.b[0]*q.tick,0],[q.b[1]*q.tick,q.cents],[q.off*q.tick,q.cents]]);
  assert.equal(main(b)[0].id,'pluck');
  assert.deepEqual(signed(main(a)[0]),signed(main(b)[0]));
  assert.deepEqual(reference(a),reference(b));
  close(main(a)[0].knots[0].hz,frequency(q.target));
  close(main(b)[0].knots[0].hz,frequency(q.open));
  close(main(b)[0].knots.at(-1).hz,reference(b).knots[0].hz);
  close(Math.sqrt(main(b)[0].knots[1].hz*main(b)[0].knots[2].hz),frequency(q.open+q.cents/200));
 }
});

test('exhaustive independent timing cross-product admits 6/10 guide and 3/21 transfer placements',()=>{
 for(const [id,q] of Object.entries(specs)){
  const picks={a:[],b:[]};
  for(const take of ['a','b'])for(let start=0;start<q.off;start++)for(let reach=0;reach<q.off;reach++){
   const d=pair(id,{[take]:{start,reach}});
   const allowed=start<reach&&(take==='a'?reach<q.pluck:
    start>=q.pluck+1&&reach>=start+2&&reach<=q.off-2);
   const g=detail(id,d,take);
   assert.equal(g.pass,allowed,JSON.stringify({id,take,start,reach}));
   if(allowed)picks[take].push([start,reach]);
  }
  assert.deepEqual([picks.a.length,picks.b.length],q.counts);
 }
});

test('strict before/after can reject identical or plausible endpoints without inventing a fresh note',()=>{
 for(const [id,q] of Object.entries(specs)){
  const base=pair(id),a=pair(id,{a:{reach:q.pluck}}),b=pair(id,{b:{start:q.pluck}});
  assert.deepEqual(main(auditionPlan(id,'a',a)),main(auditionPlan(id,'a',base)));
  for(const [take,d] of [['a',a],['b',b]]){
   const g=detail(id,d,take);
   assert.equal(g.contourPass,true);
   assert.equal(g.targetPass,true);
   assert.equal(g.attackPass,true);
   assert.equal(g.timingPass,false);
   assert.equal(g.pass,false);
  }
 }
});

test('wrong press string does not bend the struck string or the later immutable calibration reference',()=>{
 for(const [id,q] of Object.entries(specs)){
  const d=pair(id,{a:{string:q.ref},b:{string:q.string+3}}),g=grade(id,d),fixed=auditionPlan(id,'fixed');
  for(const take of ['a','b']){
   const plan=auditionPlan(id,take,d),x=g.takes.find(x=>x.id===take);
   assert.notEqual(plan.press.string,q.string);
   assert.equal(plan.press.releaseTick,q.off);
   assert.deepEqual(plan.events,fixed.events);
   assert.ok(reference(plan).startTick>plan.press.releaseTick);
   assert.equal(x.stringPass,false);
   assert.equal(x.amountPass,true);
   assert.equal(x.targetPass,false);
   assert.equal(x.attackPass,true);
   assert.equal(x.pass,false);
  }
 }
});

test('wrong amount, reversed ramp, too-short bend and too-short target hold fail separately',()=>{
 for(const [id,q] of Object.entries(specs)){
  const amount=q.cents===100?200:100;
  const wrong=pair(id,{a:{cents:amount},b:{cents:amount}});
  for(const t of grade(id,wrong).takes){
   assert.equal(t.timingPass,true);assert.equal(t.orderedPass,true);assert.equal(t.contourPass,true);
   assert.equal(t.amountPass,false);assert.equal(t.targetPass,false);assert.equal(t.endCents,amount);assert.equal(t.pass,false);
  }
  const reversed=pair(id,{b:{start:q.pluck+3,reach:q.pluck+2}});
  assert.equal(detail(id,reversed,'b').orderedPass,false);
  assert.equal(auditionPlan(id,'b',reversed).press,null);
  assert.deepEqual(auditionPlan(id,'b',reversed).events,auditionPlan(id,'fixed').events);
  for(const b of [{start:q.pluck+1,reach:q.pluck+2},{start:q.pluck+1,reach:q.off-1}]){
   const d=pair(id,{b}),g=detail(id,d,'b');
   assert.equal(g.contourPass,true);assert.equal(g.targetPass,true);assert.equal(g.orderedPass,true);
   assert.equal(g.timingPass,false);assert.equal(g.pass,false);
  }
 }
});

test('authored re-strike actually splits the same target string and fails even if pitch trajectory still agrees',()=>{
 for(const [id,q] of Object.entries(specs)){
  const cut=q.b[0]+1,d=pair(id,{b:{repluck:cut}}),p=auditionPlan(id,'b',d);
  const [first,second]=main(p);
  assert.deepEqual(main(p).map(e=>[e.id,e.startTick,e.endTick]),[['pluck',q.pluck,cut],['repluck',cut,q.off]]);
  assert.equal(first.string,second.string);
  assert.equal(first.knots.at(-1).atMs,second.knots[0].atMs);
  assert.equal(first.knots.at(-1).hz,second.knots[0].hz);
  assert.deepEqual(reference(p),reference(auditionPlan(id,'fixed')));
  const g=detail(id,d,'b');
  assert.equal(g.attackCount,2);assert.equal(g.attackPass,false);
  assert.equal(g.contourPass,true);assert.equal(g.targetPass,true);assert.equal(g.pass,false);
 }
});

test('incomplete, mismatched or malformed drafts never synthesize an unseen automatic pressure answer',()=>{
 assert.equal(getStudy('elsewhere'),null);
 assert.equal(emptyDraft('elsewhere'),null);
 assert.equal(update('elsewhere',null,null),null);
 assert.equal(auditionPlan('guide','other'),null);
 assert.equal(grade('elsewhere',null),null);
 const d=emptyDraft('guide'),written=edit('guide',d,'b',{string:'5',start:-1,reach:12,cents:0,repluck:12});
 assert.deepEqual(written,d);
 assert.equal(grade('guide',written).complete,false);
 assert.deepEqual(auditionPlan('guide','b',written).events,auditionPlan('guide','fixed').events);
 assert.deepEqual(auditionPlan('guide','a',pair('transfer')).events,auditionPlan('guide','fixed').events);
 const after=edit('guide',pair('guide'),'a',{cents:null});
 assert.equal(grade('guide',after).pass,false);
 assert.equal(auditionPlan('guide','a',after).press,null);
});

test('public lesson, edited draft and traversed plans are detached; fixed audition cannot receive user edits',()=>{
 const snapshot=structuredClone(getStudy('guide')),exposed=getStudy('guide');
 exposed.strings[4].midi=99;exposed.amountOptions[0].cents=200;exposed.pressSlots.push(90);exposed.rubric.minBendTicks=0;
 assert.deepEqual(getStudy('guide'),snapshot);
 const original=pair('guide'),before=structuredClone(original),pending=edit('guide',original,'b',{repluck:7});
 assert.deepEqual(original,before);
 assert.notDeepEqual(original,pending);
 const a=auditionPlan('guide','b',original),copy=structuredClone(a);
 a.events[0].knots[0].hz=0;a.press.releaseTick=0;
 assert.deepEqual(auditionPlan('guide','b',original),copy);
 assert.deepEqual(auditionPlan('guide','fixed',pending),auditionPlan('guide','fixed'));
});

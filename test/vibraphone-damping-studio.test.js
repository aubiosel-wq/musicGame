import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/vibraphone-damping-studio-model.js';

const source={
  guide:[[60,0,8],[64,0,8],[67,2,4],[69,4,6]],
  transfer:[[55,0,9],[62,0,9],[70,1,3],[72,3,5],[74,6,8]]
};
const spots={
  guide:[['spot',67,4],['spot',69,6],['pedal',null,8]],
  transfer:[['spot',70,3],['spot',72,5],['spot',74,8],['pedal',null,9]]
};
const setup=(id,writes=[])=>writes.reduce((d,[type,bar,tick],index)=>{
  const s=update(id,d,{kind:'type',index,value:type});
  const b=update(id,s,{kind:'bar',index,value:bar});
  return update(id,b,{kind:'tick',index,value:tick});
},emptyDraft(id));
const eventBits=plan=>plan.events.map(e=>[e.midi,e.startTick,e.endTick,e.atMs,e.durationMs]);

test('fixed original scores publish authored pitch/start/release, not private action solutions or hardware claims',()=>{
  for(const [id,tickMs,maxTick,tailTick,durationMs] of [
    ['guide',240,8,10,2600],['transfer',210,9,11,2510]
  ]){
    const meta=getStudy(id),fixed=auditionPlan(id);
    assert.deepEqual([meta.tickMs,meta.maxTick,meta.tailTick,meta.durationMs],[tickMs,maxTick,tailTick,durationMs]);
    assert.deepEqual(meta.notes.map(n=>[n.midi,n.startTick,n.endTick]),source[id]);
    assert(meta.notes.every(n=>!Object.hasOwn(n,'releaseType')&&!Object.hasOwn(n,'solution')));
    assert.deepEqual(meta.actionTicks,Array.from({length:tailTick+1},(_,i)=>i));
    assert.deepEqual(meta.actionTypes.map(t=>t.id),['spot','pedal']);
    assert(meta.simulatedPedal&&!meta.acousticTechniqueAssessed);
    assert.equal(meta.actionSlots,meta.actionCount+2);
    assert.deepEqual(fixed.actions,[]);
    assert(fixed.events.every(n=>n.voice==='reference'&&n.actualEndTick===n.endTick));
    assert.deepEqual(eventBits(fixed),source[id].map(([m,a,z])=>[m,a,z,a*tickMs,(z-a)*tickMs]));
  }
});

test('signed score remains fixed while correct spots and only the final pedal clear actual ringing bars',()=>{
  for(const id of ['guide','transfer']){
    const d=setup(id,spots[id]),r=grade(id,d);
    assert(r.complete&&r.pass&&r.releasePass&&r.spotPass&&r.pedalPass&&r.actionsPass&&r.techniquePass);
    const fixed=auditionPlan(id,'fixed',d),draft=auditionPlan(id,'draft',d);
    assert.deepEqual(eventBits(draft),eventBits(fixed));
    assert(draft.events.every(n=>n.voice==='vibe'));
    assert.deepEqual(r.actions.filter(a=>a.effect==='spot').map(a=>a.endedBars),spots[id].slice(0,-1).map(row=>[row[1]]));
    const pedal=r.actions.find(a=>a.effect==='pedal');
    assert.deepEqual(pedal.endedBars,source[id].slice(0,2).map(row=>row[0]));
    assert.deepEqual(pedal.ringingAfter,[]);
    assert(r.notes.slice(0,2).every(n=>n.releaseType==='pedal'));
    assert(r.notes.slice(2).every(n=>n.releaseType==='spot'));
    const reordered=setup(id,[...spots[id]].reverse());
    assert(grade(id,reordered).pass,'slot index does not alter the chronological plan');
    assert.deepEqual(eventBits(auditionPlan(id,'draft',reordered)),eventBits(fixed));
  }
});

test('global clear at onset changes old resonance, not the same-tick new attack or its future damping',()=>{
  const d=setup('guide',[['pedal',null,4],['spot',69,6],['pedal',null,8]]);
  const r=grade('guide',d);
  assert(r.complete&&!r.pass&&!r.releasePass&&!r.pedalPass);
  assert.deepEqual(r.actions[0].ringingBefore,[60,64,67]);
  assert.deepEqual(r.actions[0].endedBars,[60,64,67]);
  assert.deepEqual(r.actions[0].ringingAfter,[]);
  assert.deepEqual(r.actions[1].ringingBefore,[69]);
  assert.deepEqual(r.actions[1].endedBars,[69]);
  assert.equal(r.actions[2].effect,'idle');
  assert.deepEqual(r.notes.map(n=>n.actualEndTick),[4,4,4,6]);
  const dAu=auditionPlan('guide','draft',d);
  assert.deepEqual(dAu.events.map(n=>[n.midi,n.startTick,n.endTick]),[[60,0,4],[64,0,4],[67,2,4],[69,4,6]]);
  assert.deepEqual(auditionPlan('guide','fixed',d),auditionPlan('guide'));
});

test('contact on a bar that begins now or later is idle and cannot silently pre-clear it',()=>{
  const d=setup('transfer',[
    ['spot',72,3],['spot',74,6],['spot',74,8],['pedal',null,9]
  ]);
  const r=grade('transfer',d);
  assert.deepEqual(r.actions.slice(0,2).map(n=>[n.effect,n.endedBars]),[['idle',[]],['idle',[]]]);
  assert.equal(r.notes.find(n=>n.midi===72).actualEndTick,9);
  assert.equal(r.notes.find(n=>n.midi===74).startTick,6);
  assert.equal(r.notes.find(n=>n.midi===74).actualEndTick,8);
  assert.equal(r.notes.find(n=>n.midi===70).actualEndTick,9);
  assert(!r.releasePass&&!r.actionsPass&&!r.pass);
  const t0=setup('guide',[['pedal',null,0]]);
  assert.equal(grade('guide',t0).actions[0].effect,'idle');
  assert(grade('guide',t0).notes.every(n=>n.actualEndTick===null));
});

test('identical pitch and release audio does not satisfy the required collective pedal gesture by itself',()=>{
  const d=setup('guide',[...spots.guide.slice(0,-1),['spot',60,8],['spot',64,8]]);
  const r=grade('guide',d);
  assert(r.complete&&r.releasePass&&r.spotPass&&!r.pedalPass&&!r.techniquePass&&!r.pass);
  assert.deepEqual(eventBits(auditionPlan('guide','draft',d)),eventBits(auditionPlan('guide','fixed',d)));
  assert.deepEqual(r.notes.slice(0,2).map(n=>n.releaseType),['spot','spot']);
});

test('extra idle or duplicate gestures reject an otherwise exact take without killing any unrelated pitch',()=>{
  const dup=setup('transfer',[...spots.transfer,['spot',70,3],['pedal',null,10]]);
  const r=grade('transfer',dup);
  assert(r.releasePass&&r.spotPass&&r.pedalPass);
  assert(!r.actionsPass&&!r.pass);
  assert.deepEqual(r.actions.slice(4).map(n=>[n.effect,n.endedBars]),[['idle',[]],['idle',[]]]);
  assert.deepEqual(eventBits(auditionPlan('transfer','draft',dup)),eventBits(auditionPlan('transfer')));
  const combined=setup('guide',[...spots.guide,['spot',60,8]]);
  const sameTick=grade('guide',combined);
  assert(sameTick.releasePass&&!sameTick.pedalPass&&!sameTick.pass);
  assert.deepEqual(sameTick.actions[2].endedBars,[64],'spot is applied first even when written in a later slot');
});

test('missing, early and late releases do not become success by the presentation tail',()=>{
  for(const id of ['guide','transfer']){
    const blank=emptyDraft(id),r=grade(id,blank);
    const plan=auditionPlan(id,'draft',blank),meta=getStudy(id);
    assert(!r.complete&&!r.pass&&!r.releasePass);
    assert(r.notes.every(n=>n.actualEndTick===null&&n.releaseType===null));
    assert(plan.events.every(n=>n.endTick===meta.tailTick&&n.actualEndTick===null));
    assert.equal(plan.events.length,meta.notes.length);
  }
  const late=setup('guide',[['spot',67,3],['spot',69,7],['pedal',null,10]]);
  const r=grade('guide',late);
  assert.deepEqual(r.notes.map(n=>n.actualEndTick),[10,10,3,7]);
  assert(r.complete&&!r.releasePass&&!r.techniquePass&&!r.pass);
});

test('strict action shape, clearing and view copies do not admit malformed/stale drafts',()=>{
  const base=emptyDraft('guide');
  for(const a of [
    {kind:'bar',index:0,value:67},{kind:'type',index:0,value:'roll'},
    {kind:'tick',index:0,value:11},{kind:'tick',index:1,value:'4'},{kind:'type',index:5,value:'spot'},
  ])assert.deepEqual(update('guide',base,a),base);
  const good=setup('guide',spots.guide);
  assert(grade('guide',good).pass&&!grade('transfer',good).pass);
  const cleared=update('guide',good,{kind:'clear',index:0});
  assert(!grade('guide',cleared).pass&&grade('guide',good).pass);
  const pedal=update('guide',good,{kind:'type',index:0,value:'pedal'});
  assert.equal(pedal.actions[0].bar,null);
  assert(!grade('guide',pedal).pass);
  const forged={...good,actions:good.actions.map(a=>({...a}))};
  forged.actions[3]={type:null,tick:null,bar:999};
  assert(grade('guide',forged).malformed&&!grade('guide',forged).pass);
  assert(!grade('guide',{...good,actions:Array(5)}).pass);
  const foreign=setup('transfer',spots.transfer);
  assert(!grade('guide',foreign).pass);
  for(const id of [null,undefined,'constructor','__proto__','missing']){
    assert.equal(getStudy(id),null);assert.equal(grade(id,base),null);assert.equal(auditionPlan(id),null);
  }
  assert.equal(auditionPlan('guide','model'),null);
  const meta=getStudy('guide');meta.notes[0].midi=0;meta.bars[0].id=0;meta.actionTypes[0].id='broken';
  assert.equal(getStudy('guide').notes[0].midi,60);
  assert.equal(getStudy('guide').bars[0].id,60);
  assert.equal(getStudy('guide').actionTypes[0].id,'spot');
});

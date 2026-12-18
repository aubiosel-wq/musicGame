import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES, cueName, evaluate, schedulePlan} from '../src/community-rehearsal-model.js';
import {deskGeometry} from '../src/community-rehearsal-scene.js';
test('sound and silent visual cues share musical clock and a clearly different transfer meter',()=>{
 assert.deepEqual(Object.values(CASES).map(c=>c.meter),[4,3]);
 for(const c of Object.values(CASES)){
  const acoustic=schedulePlan(c),visual=schedulePlan(c,'visual'),window=60/c.bpm;
  assert.deepEqual(acoustic.events.map(({gain,...e})=>e),visual.events.map(({gain,...e})=>e));
  assert.ok(visual.events.every(e=>e.gain===0));
  assert.ok(acoustic.events.every((e,i)=>e.gain===.085&&Math.abs(e.at-c.guide[i].tick*window)<1e-9&&e.gate<window));
  assert.ok(acoustic.duration>acoustic.events.at(-1).at);
 }
});
test('a correct beat cannot grant recording permission or change the person who decides',()=>{
 for(const c of Object.values(CASES)){
  const strict={cue:c.access,authority:c.voice,consent:c.consent};
  const entries=c.guide.filter(x=>x.role==='entry'&&x.group===c.targetGroup);
  assert.ok(entries.length>=2);
  for(const e of entries){
   assert.equal(evaluate(c,strict,e.tick).accepted,true);
   assert.deepEqual(evaluate(c,{...strict,consent:'publish'},e.tick),{bridge:true,timing:true,authority:true,hold:false,accepted:false});
   assert.deepEqual(evaluate(c,{...strict,authority:'staff'},e.tick),{bridge:true,timing:true,authority:false,hold:true,accepted:false});
  }
  for(const bad of [null,0,1,'7',Infinity,c.guide.find(x=>x.role==='cut').tick]){
   assert.equal(evaluate(c,strict,bad).bridge,false);
  }
  assert.equal(evaluate(c,{...strict,cue:'remove-entry'},entries[0].tick).bridge,false);
 }
});
test('perspective hit axes keep every cue distinguishable on touch width',()=>{
 for(const c of Object.values(CASES))for(const w of [260,500,1024]){
  const g=deskGeometry(w,212,c),x=g.events.map(e=>e.x);
  assert.ok(x.every(p=>p>0&&p<w));
  assert.ok(x.slice(1).every((v,i)=>v-x[i]>16));
 }
});

const answer=c=>({cue:c.access,authority:c.voice,consent:c.consent});
test('Atrium requires a second-group handoff at the actual marked tick, not any entry',()=>{
 const c=CASES.atrium;
 for(const x of [0,1,2,3,4,5,6,8,9,11,7.01,10.01,'7',null]){
  const grade=evaluate(c,answer(c),x);
  assert.equal(grade.timing,false,'false handoff at '+x);
  assert.equal(grade.accepted,false,'false acceptance at '+x);
 }
 for(const x of [7,10]){
  const grade=evaluate(c,answer(c),x);assert.equal(grade.timing,true);assert.equal(grade.accepted,true);
  for(const changed of [{cue:'skip-loop'},{authority:'staff'},{consent:'publish'}]){
   assert.equal(evaluate(c,{...answer(c),...changed},x).accepted,false);
  }
 }
});
test('same timeline is shown in text/silent and made discriminable in audio; library retains its two joint entries',()=>{
 const c=CASES.atrium,a=schedulePlan(c,'audible'),silent=schedulePlan(c,'visual');
 assert.deepEqual(a.events.map(e=>e.tick),[1,3,6,7,10]);
 assert.deepEqual(a.events.map(e=>e.frequency),[440,660,330,880,880]);
 assert.deepEqual(a.events.map(cueName),['预备','第一组入拍','收住','第二组接棒','第二组接棒']);
 assert.deepEqual(silent.events,a.events.map(e=>({...e,gain:0})));
 for(const x of [5,11])assert.equal(evaluate(CASES.library,answer(CASES.library),x).accepted,true);
 assert.equal(evaluate(CASES.library,answer(CASES.library),8).accepted,false);
 assert.deepEqual(schedulePlan(CASES.library).events.map(e=>e.frequency),[440,660,330,660]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan,leadWitness} from '../src/agbadza-response-model.js';

const signed={
 guide:{tick:250,bell:[0,2,4,8,10],step:[0,3,6,9],second:[58,39],mode:['early','late'],
  melody:[[1,5,67],[7,10,65]],
  good:[[[4,'open'],[5,'rim']],[[8,'rim'],[11,'open']]],
  alt:[[[4,'open'],[7,'rim']],[[10,'rim'],[11,'open']]]},
 transfer:{tick:220,bell:[0,2,3,5,8,9],step:[1,4,7,10],second:[39,58],mode:['late','early'],
  melody:[[2,6,69],[8,11,64]],
  good:[[[8,'rim'],[11,'open']],[[3,'open'],[6,'rim']]],
  alt:[[[9,'rim'],[11,'open']],[[5,'open'],[6,'rim']]]}
};
const act=(id,d,type,cycle,value,phase)=>{
 const next=update(id,d,type==='hit'?{type,cycle,phase,value}:{type,cycle,value});
 assert.ok(next);return next;
};
function written(id,rows=signed[id].good,marks=signed[id].mode){
 let d=emptyDraft(id);
 for(let i=0;i<2;i++){
  d=act(id,d,'window',i,marks[i]);
  for(const [phase,tone] of rows[i])d=act(id,d,'hit',i,tone,phase);
 }
 return d;
}
const hzs=midi=>440*2**((midi-69)/12);
const slice=({role,cycle,phase,atTick,atMs,endMs,durationMs,midi,hz,wave,gain,attackMs,releaseMs})=>
 [role,cycle,phase,atTick,atMs,endMs,durationMs,midi,hz,wave,gain,attackMs,releaseMs];
const expectedEvent=(role,c,phase,tick,midi,wave,gain,length,attack,release)=>{
 const n=12*c+phase,at=n*tick;
 return [role,c,phase,n,at,at+length,length,midi,hzs(midi),wave,gain,attack,release];
};
function bits(g){
 return [g.complete,g.cue,g.placement,g.relation,g.stepClear,g.passed];
}

test('public score has only fixed anchors and common instructions, not the signed lead per cycle',()=>{
 const a=getStudy('guide'),b=getStudy('transfer');
 assert.equal(getStudy('__proto__'),null);assert.equal(getStudy(['guide']),null);
 assert.equal(a.cueRules,b.cueRules);
 assert.deepEqual(a.windowOptions.map(({id,startPhase,endPhase})=>[id,startPhase,endPhase]),
  [['early',3,8],['late',8,12]]);
 assert.deepEqual(a.strokeOptions.map(x=>x.id),['open','rim']);
 assert.deepEqual([a.cycleTicks,a.cycles,a.ticks,b.cycleTicks,b.cycles,b.ticks],[12,2,24,12,2,24]);
 for(const [id,c] of Object.entries(signed)){
  const s=getStudy(id);assert.ok(Object.isFrozen(s.steps[0]));
  assert.equal(s.durationMs,24*c.tick);assert.equal(s.tickMs,c.tick);
  assert.deepEqual(s.bellPhases,c.bell);assert.deepEqual(s.stepPhases,c.step);
  assert.deepEqual(s.steps.map(x=>[x.cycle,x.phase,x.atTick,x.atMs,x.direction]),
   [0,1].flatMap(i=>c.step.map(p=>[i,p,12*i+p,(12*i+p)*c.tick,'forward'])));
  for(const k of ['called','correct','events','lead','base','proof'])assert.equal(Object.hasOwn(s,k),false);
  assert.ok(!new RegExp(c.mode[0]+'.{0,12}'+c.mode[1]).test(JSON.stringify(s.steps)));
 }
});

test('signed identical per-loop primer, bell and floor; second lead and unchanged synth role clocks are literal',()=>{
 for(const [id,c] of Object.entries(signed)){
  const source=auditionPlan(id),raw=auditionPlan(id,null,'source');
  assert.deepEqual(source.events,raw.events);
  assert.equal(raw.durationMs,24*c.tick);assert.equal(raw.scope,'source');
  const ids=new Set(raw.events.map(e=>e.id));assert.equal(ids.size,raw.events.length);
  for(const role of ['bell','lead','melody']){
   const plan=auditionPlan(id,null,role);
   assert.equal(plan.durationMs,raw.durationMs);assert.equal(plan.tickMs,c.tick);
   assert.deepEqual(plan.events,raw.events.filter(e=>e.role===role));
   for(const i of [0,1]){
    const expected=role==='bell'?c.bell.map(p=>expectedEvent(role,i,p,c.tick,88,'sine',.06,63,4,20)):
     role==='lead'?[expectedEvent(role,i,1,c.tick,45,'triangle',.12,115,8,36),
      expectedEvent(role,i,2,c.tick,c.second[i],'triangle',.12,115,8,36)]:
      c.melody.map(([a,b,m])=>expectedEvent(role,i,a,c.tick,m,'sine',.05,(b-a)*c.tick,20,60));
    assert.deepEqual(plan.events.filter(e=>e.cycle===i).map(slice),expected);
   }
  }
  const lead=leadWitness(id);
  assert.ok(Object.isFrozen(lead[0]));
  assert.deepEqual(lead,[0,1].map(i=>({
   cycle:i,firstAtMs:(12*i+1)*c.tick,secondAtMs:(12*i+2)*c.tick,
   relative:c.second[i]>45?'higher':'lower',
  })));
  assert.ok(raw.events.every(e=>e.endMs<=raw.durationMs&&e.durationMs>e.attackMs+e.releaseMs));
 }
 assert.equal(leadWitness('invented'),null);
});

test('all 2112 local two-strike writes/claims match independently signed criteria',()=>{
 for(const [id,c] of Object.entries(signed))for(const i of [0,1]){
  let accepted=0;
  for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)for(const x of ['open','rim'])for(const y of ['open','rim'])
   for(const choice of ['early','late']){
    const rows=structuredClone(c.good),marks=c.mode.slice();
    rows[i]=[[a,x],[b,y]];marks[i]=choice;
    const actual=grade(id,written(id,rows,marks)),r=actual.rows[i];
    const p=choice==='early'?[3,8]:[8,12];
    const match=c.mode[i]===choice,space=a>=p[0]&&b<p[1];
    const shape=c.bell.includes(a)&&!c.bell.includes(b)&&(
     choice==='early'?(x==='open'&&y==='rim'):(x==='rim'&&y==='open'));
    const clear=!c.step.includes(a)&&!c.step.includes(b);
    assert.deepEqual(bits(r),[true,match,space,shape,clear,match&&space&&shape&&clear]);
    assert.deepEqual(bits(actual),bits(r));
    if(actual.passed)accepted++;
   }
  assert.equal(accepted,2);
  assert.equal(grade(id,written(id,c.alt)).passed,true);
 }
});

test('citation choice, phase, note relation and independent floor-preservation each have strong negatives',()=>{
 const d=written('guide'),base=signed.guide.good;
 assert.deepEqual(bits(grade('guide',d)),[true,true,true,true,true,true]);
 const same=act('guide',d,'window',0,'late');
 assert.deepEqual(auditionPlan('guide',same).events,auditionPlan('guide',d).events);
 assert.equal(grade('guide',same).rows[0].cue,false);
 assert.equal(grade('guide',same).rows[0].placement,false);
 const localGoodWrong=written('guide',[base[1],base[1]],['late','late']);
 assert.deepEqual(bits(grade('guide',localGoodWrong)),[true,false,true,true,true,false]);
 const wrongPlacement=written('guide',[[[8,'open'],[11,'rim']],base[1]]);
 assert.deepEqual(bits(grade('guide',wrongPlacement)),[true,true,false,true,true,false]);
 const shiftOnly=written('guide',[base[0],[[8,'open'],[11,'rim']]]);
 assert.deepEqual(bits(grade('guide',shiftOnly)),[true,true,true,false,true,false]);
 const protectedFloor=written('guide',[[[4,'open'],[6,'rim']],base[1]]);
 assert.deepEqual(bits(grade('guide',protectedFloor)),[true,true,true,true,false,false]);
 const movedOffBell=written('guide',[[[5,'open'],[7,'rim']],base[1]]);
 assert.deepEqual(bits(grade('guide',movedOffBell)),[true,true,true,false,true,false]);
 const copiedGuide=written('transfer',base,signed.guide.mode);
 assert.equal(grade('transfer',copiedGuide).cue,false);
 assert.ok(auditionPlan('guide',shiftOnly,'response').events.length===4);
});

test('actual current notes change only the literal response channel; no automatic solution or changed fixed tracks',()=>{
 for(const [id,c] of Object.entries(signed)){
  const a=written(id),b=written(id,c.alt);
  const bad=written(id,[[[0,'rim'],[2,'rim']],[[0,'rim'],[2,'rim']]],['early','early']);
  const original=auditionPlan(id,null,'source').events;
  for(const d of [a,b,bad]){
   const both=auditionPlan(id,d,'all'),reply=auditionPlan(id,d,'response');
   assert.deepEqual(both.events.filter(e=>e.role!=='response'),original);
   assert.deepEqual(auditionPlan(id,d,'source').events,original);
   assert.deepEqual(both.events.filter(e=>e.role==='response'),reply.events);
   const expected=d.rows.flatMap((row,i)=>row.hits.map(({phase,tone})=>tone==='open'
    ?expectedEvent('response',i,phase,c.tick,60,'triangle',.115,95,6,34)
    :expectedEvent('response',i,phase,c.tick,75,'sine',.095,55,4,17)));
   assert.deepEqual(reply.events.map(slice),expected);
   assert.ok(reply.events.every(e=>Object.isFrozen(e)));
  }
  assert.notDeepEqual(auditionPlan(id,a,'response').events,auditionPlan(id,b,'response').events);
  assert.deepEqual(auditionPlan(id,null,'response').events,[]);
  const partial=act(id,emptyDraft(id),'hit',0,'rim',0);
  assert.deepEqual(auditionPlan(id,partial,'response').events.map(e=>[e.atMs,e.midi,e.tone]),[[0,75,'rim']]);
  assert.equal(grade(id,partial).complete,false);
 }
});

test('branded drafts, note identity and bounded updates do not accept transfer of source or forged checks',()=>{
 const d=emptyDraft('guide');
 assert.ok(Object.isFrozen(d.rows[0].hits));assert.equal(emptyDraft('other'),null);
 assert.equal(grade('guide',{...d}),null);
 assert.equal(auditionPlan('guide',d,'proof'),null);
 assert.equal(auditionPlan('transfer',d,'all'),null);
 for(const a of [null,{type:'window',cycle:0,value:['early']},{type:'window',cycle:0,value:'__proto__'},
  {type:'window',cycle:0,value:'early',phase:3},{type:'window',cycle:2,value:'early'},
  {type:'window',cycle:'0',value:'early'},{type:'hit',cycle:0,phase:12,value:'rim'},
  {type:'hit',cycle:0,phase:-1,value:'rim'},{type:'hit',cycle:0,phase:0,value:'lead'},
  {type:'hit',cycle:0,phase:0,value:'rim',[Symbol('extra')]:1}])
  assert.equal(update('guide',d,a),null);
 assert.equal(update('guide',d,{type:'window',cycle:0,value:null}),d);
 const full=written('guide');
 assert.equal(update('guide',full,{type:'hit',cycle:0,phase:7,value:'open'}),null);
 const cleared=act('guide',full,'hit',0,null,4);
 assert.equal(grade('guide',cleared).complete,false);
 assert.deepEqual(cleared.rows[0].hits,[{phase:5,tone:'rim'}]);
 assert.equal(cleared.rows[1],full.rows[1]);
 assert.equal(grade('guide',full).passed,true);
});
